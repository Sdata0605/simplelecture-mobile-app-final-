// iOS In-App Purchase for courses (Apple guideline 3.1.1).
// Android and web keep using Razorpay (see payment.ts / razorpayCheckout.ts).
//
// Flow per course:
//   1. requestPurchase() opens the Apple payment sheet for the product
//      `com.edulearn.mobile.course.<courseId>`.
//   2. The purchase is sent to the verify-apple-purchase edge function, which checks it
//      with Apple and enrolls the student.
//   3. Only after the server accepts it is the transaction finished. Unfinished
//      transactions are replayed by StoreKit, so a failed server call is retried later.

import { Platform } from 'react-native';
import {
  initConnection,
  fetchProducts,
  requestPurchase,
  finishTransaction,
  restorePurchases as restoreStorePurchases,
  getAvailablePurchases,
  purchaseUpdatedListener,
  purchaseErrorListener,
  ErrorCode,
  type Purchase,
} from 'expo-iap';
import { getValidAccessToken } from './supabase';

const SUPABASE_URL = 'https://oxwhqvsoelqqsblmqkxx.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im94d2hxdnNvZWxxcXNibG1xa3h4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTk1MTU4NTgsImV4cCI6MjA3NTA5MTg1OH0.nZbWSb9AQK5uGAQmc7zXAceTHm9GRQJvqkg4-LNo_DM';
const EDGE_FUNCTIONS_BASE_URL = `${SUPABASE_URL}/functions/v1`;

export const IAP_PRODUCT_PREFIX = 'com.edulearn.mobile.course.';

export const isIapPlatform = (): boolean => Platform.OS === 'ios';

export const productIdForCourse = (courseId: string): string => `${IAP_PRODUCT_PREFIX}${courseId}`;

export const courseIdForProduct = (productId: string): string | null =>
  productId.startsWith(IAP_PRODUCT_PREFIX) ? productId.slice(IAP_PRODUCT_PREFIX.length) : null;

export interface IapResult {
  success: boolean;
  cancelled?: boolean;
  error?: string;
  courseId?: string;
}

let connected = false;
const ensureConnection = async (): Promise<void> => {
  if (connected) return;
  await initConnection();
  connected = true;
};

/** Localized price text from the App Store (e.g. "₹499.00"), keyed by course id. */
export const fetchCoursePrices = async (courseIds: string[]): Promise<Record<string, string>> => {
  if (!isIapPlatform() || courseIds.length === 0) return {};
  try {
    await ensureConnection();
    const products = await fetchProducts({
      skus: courseIds.map(productIdForCourse),
      type: 'in-app',
    });
    const prices: Record<string, string> = {};
    for (const p of products ?? []) {
      const courseId = courseIdForProduct(p.id);
      if (courseId) prices[courseId] = p.displayPrice;
    }
    return prices;
  } catch (error) {
    console.warn('[IAP] Could not load prices:', error);
    return {};
  }
};

/** Sends a store purchase to the server, which checks it with Apple and enrolls the student. */
const verifyWithServer = async (
  courseId: string,
  purchase: Purchase,
): Promise<{ verified: boolean; error?: string }> => {
  const token = await getValidAccessToken().catch(() => null);
  if (!token) return { verified: false, error: 'Please log in again to finish your purchase.' };

  try {
    const response = await fetch(`${EDGE_FUNCTIONS_BASE_URL}/verify-apple-purchase`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        courseId,
        productId: purchase.productId,
        transactionId: purchase.transactionId,
        signedTransaction: purchase.purchaseToken,
      }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.verified) {
      return { verified: false, error: data.error || 'We could not confirm your purchase. Please try Restore Purchases.' };
    }
    return { verified: true };
  } catch {
    return { verified: false, error: 'Network problem while confirming your purchase. Please try Restore Purchases later.' };
  }
};

/** Verifies a purchase on the server, then finishes it with StoreKit. */
const settlePurchase = async (courseId: string, purchase: Purchase): Promise<IapResult> => {
  const check = await verifyWithServer(courseId, purchase);
  if (!check.verified) return { success: false, error: check.error, courseId };
  await finishTransaction({ purchase, isConsumable: false });
  return { success: true, courseId };
};

/** Opens the Apple payment sheet for one course and enrolls the student when it succeeds. */
export const purchaseCourseWithIap = async (courseId: string): Promise<IapResult> => {
  if (!isIapPlatform()) return { success: false, error: 'In-app purchase is only used on iPhone and iPad.' };

  try {
    await ensureConnection();
  } catch {
    return { success: false, error: 'The App Store is not available right now. Please try again.' };
  }

  const productId = productIdForCourse(courseId);

  const outcome = await new Promise<{ purchase?: Purchase; cancelled?: boolean; error?: string }>((resolve) => {
    const purchaseSub = purchaseUpdatedListener((purchase) => {
      if (purchase.productId !== productId) return;
      purchaseSub.remove();
      errorSub.remove();
      resolve({ purchase });
    });
    const errorSub = purchaseErrorListener((err) => {
      purchaseSub.remove();
      errorSub.remove();
      if (err.code === ErrorCode.UserCancelled) {
        resolve({ cancelled: true });
      } else {
        resolve({ error: err.message || 'The purchase could not be completed.' });
      }
    });

    requestPurchase({ request: { apple: { sku: productId } }, type: 'in-app' }).catch((err: any) => {
      purchaseSub.remove();
      errorSub.remove();
      resolve({ error: err?.message || 'The purchase could not be started.' });
    });
  });

  if (outcome.cancelled) return { success: false, cancelled: true, courseId };
  if (!outcome.purchase) return { success: false, error: outcome.error, courseId };
  return settlePurchase(courseId, outcome.purchase);
};

/**
 * Restore Purchases (required by Apple for non-consumable items). Re-verifies every
 * course purchase the Apple ID owns, which re-grants access on a new phone or after reinstalling.
 */
export const restoreCoursePurchases = async (): Promise<{ restored: number; error?: string }> => {
  if (!isIapPlatform()) return { restored: 0 };
  try {
    await ensureConnection();
    await restoreStorePurchases();
    const purchases = await getAvailablePurchases();
    let restored = 0;
    for (const purchase of purchases) {
      const courseId = courseIdForProduct(purchase.productId);
      if (!courseId) continue;
      const result = await settlePurchase(courseId, purchase);
      if (result.success) restored += 1;
    }
    return { restored };
  } catch (error: any) {
    return { restored: 0, error: error?.message || 'Restore failed. Please try again.' };
  }
};
