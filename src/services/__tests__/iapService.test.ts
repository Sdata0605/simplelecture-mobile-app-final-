jest.mock('expo-iap', () => ({
  initConnection: jest.fn(),
  fetchProducts: jest.fn(),
  requestPurchase: jest.fn(),
  finishTransaction: jest.fn(),
  restorePurchases: jest.fn(),
  getAvailablePurchases: jest.fn(),
  purchaseUpdatedListener: jest.fn(),
  purchaseErrorListener: jest.fn(),
  ErrorCode: { UserCancelled: 'user-cancelled' },
}));
jest.mock('react-native', () => ({ Platform: { OS: 'ios' } }));
jest.mock('../supabase', () => ({ getValidAccessToken: jest.fn() }));

import { productIdForCourse, courseIdForProduct, IAP_PRODUCT_PREFIX } from '../iapService';

describe('iapService product ids', () => {
  const courseId = '3f2c9a1e-1b2c-4d5e-8f90-123456789abc';

  it('builds the App Store product id for a course', () => {
    expect(productIdForCourse(courseId)).toBe(`${IAP_PRODUCT_PREFIX}${courseId}`);
    expect(productIdForCourse(courseId)).toBe(`com.edulearn.mobile.course.${courseId}`);
  });

  it('round-trips a product id back to the course id', () => {
    expect(courseIdForProduct(productIdForCourse(courseId))).toBe(courseId);
  });

  it('returns null for products that are not course products', () => {
    expect(courseIdForProduct('com.edulearn.mobile.topup.hindi')).toBeNull();
    expect(courseIdForProduct('something.else')).toBeNull();
  });
});
