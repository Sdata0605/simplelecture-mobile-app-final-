// verify-apple-purchase
// Called by the iOS app after a StoreKit purchase of a course.
// 1. Checks the caller's Supabase login.
// 2. Asks Apple's App Store Server API about the transaction (signed with the App Store Connect API key).
// 3. Checks bundle id, product id, and that the purchase was not refunded/revoked.
// 4. Enrolls the student in the course.
//
// Secrets to set in Supabase (Project Settings > Edge Functions > Secrets):
//   APPLE_ISSUER_ID     - Issuer ID from App Store Connect > Users and Access > Integrations
//   APPLE_KEY_ID        - Key ID of the App Store Connect API key
//   APPLE_PRIVATE_KEY   - Contents of the AuthKey_<KEY_ID>.p8 file (PKCS#8 PEM)
//   APPLE_BUNDLE_ID     - com.edulearn.mobile
// SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase.

const PRODUCT_PREFIX = 'com.edulearn.mobile.course.';
const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  });

const base64UrlEncode = (bytes: Uint8Array | string): string => {
  const raw = typeof bytes === 'string' ? new TextEncoder().encode(bytes) : bytes;
  let binary = '';
  for (const b of raw) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

const base64UrlDecodeToString = (input: string): string => {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(input.length / 4) * 4, '=');
  const binary = atob(padded);
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
};

const pemToDer = (pem: string): ArrayBuffer => {
  const body = pem
    .replace(/-----BEGIN PRIVATE KEY-----/, '')
    .replace(/-----END PRIVATE KEY-----/, '')
    .replace(/\s+/g, '');
  const binary = atob(body);
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  return bytes.buffer;
};

// Apple requires an ES256 JWT signed with the App Store Connect API key.
const createAppleToken = async (): Promise<string> => {
  const issuer = Deno.env.get('APPLE_ISSUER_ID')!;
  const keyId = Deno.env.get('APPLE_KEY_ID')!;
  const bundleId = Deno.env.get('APPLE_BUNDLE_ID') ?? 'com.edulearn.mobile';
  const privateKeyPem = (Deno.env.get('APPLE_PRIVATE_KEY') ?? '').replace(/\\n/g, '\n');

  const now = Math.floor(Date.now() / 1000);
  const header = { alg: 'ES256', kid: keyId, typ: 'JWT' };
  const payload = { iss: issuer, iat: now, exp: now + 20 * 60, aud: 'appstoreconnect-v1', bid: bundleId };
  const signingInput = `${base64UrlEncode(JSON.stringify(header))}.${base64UrlEncode(JSON.stringify(payload))}`;

  const key = await crypto.subtle.importKey(
    'pkcs8',
    pemToDer(privateKeyPem),
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign'],
  );
  const signature = await crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    key,
    new TextEncoder().encode(signingInput),
  );
  return `${signingInput}.${base64UrlEncode(new Uint8Array(signature))}`;
};

// Production first; Apple's sandbox host is used for TestFlight / sandbox testers.
const fetchTransactionFromApple = async (transactionId: string): Promise<any> => {
  const token = await createAppleToken();
  const hosts = [
    'https://api.storekit.itunes.apple.com',
    'https://api.storekit-sandbox.itunes.apple.com',
  ];
  for (const host of hosts) {
    const res = await fetch(`${host}/inApps/v1/transactions/${encodeURIComponent(transactionId)}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.status === 404) continue;
    if (!res.ok) throw new Error(`Apple returned HTTP ${res.status}`);
    const data = await res.json();
    // signedTransactionInfo is a JWS; its payload holds the transaction fields.
    const parts = String(data.signedTransactionInfo ?? '').split('.');
    if (parts.length !== 3) throw new Error('Unexpected Apple response');
    return JSON.parse(base64UrlDecodeToString(parts[1]));
  }
  throw new Error('Transaction not found at Apple');
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS_HEADERS });
  if (req.method !== 'POST') return json({ verified: false, error: 'Method not allowed' }, 405);

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

  // 1. Who is calling?
  const authHeader = req.headers.get('Authorization') ?? '';
  if (!authHeader.startsWith('Bearer ')) return json({ verified: false, error: 'Not logged in' }, 401);
  const userRes = await fetch(`${supabaseUrl}/auth/v1/user`, {
    headers: { apikey: anonKey, Authorization: authHeader },
  });
  if (!userRes.ok) return json({ verified: false, error: 'Please log in again' }, 401);
  const userId: string = (await userRes.json()).id;

  // 2. What did they buy?
  let body: { courseId?: string; productId?: string; transactionId?: string };
  try {
    body = await req.json();
  } catch {
    return json({ verified: false, error: 'Invalid request' }, 400);
  }
  const { courseId, productId, transactionId } = body;
  if (!courseId || !productId || !transactionId) return json({ verified: false, error: 'Missing purchase details' }, 400);
  if (productId !== `${PRODUCT_PREFIX}${courseId}`) return json({ verified: false, error: 'Product does not match course' }, 400);

  // 3. Ask Apple whether this transaction is real and still valid.
  let tx: any;
  try {
    tx = await fetchTransactionFromApple(transactionId);
  } catch (err) {
    console.error('[verify-apple-purchase] Apple lookup failed:', err);
    return json({ verified: false, error: 'We could not confirm your purchase with Apple. Please try again.' }, 502);
  }

  if (tx.bundleId !== (Deno.env.get('APPLE_BUNDLE_ID') ?? 'com.edulearn.mobile')) {
    return json({ verified: false, error: 'Purchase is for a different app' }, 400);
  }
  if (tx.productId !== productId) return json({ verified: false, error: 'Purchase does not match course' }, 400);
  if (tx.revocationDate) return json({ verified: false, error: 'This purchase was refunded' }, 403);

  // 4. Enroll the student (update the row if it exists but is inactive).
  const headers = {
    apikey: serviceKey,
    Authorization: `Bearer ${serviceKey}`,
    'Content-Type': 'application/json',
  };
  const existingRes = await fetch(
    `${supabaseUrl}/rest/v1/enrollments?student_id=eq.${userId}&course_id=eq.${courseId}&select=id,is_active`,
    { headers },
  );
  const existing = existingRes.ok ? await existingRes.json() : [];

  if (existing.length > 0) {
    if (!existing[0].is_active) {
      await fetch(`${supabaseUrl}/rest/v1/enrollments?id=eq.${existing[0].id}`, {
        method: 'PATCH',
        headers: { ...headers, Prefer: 'return=minimal' },
        body: JSON.stringify({ is_active: true }),
      });
    }
    return json({ verified: true, courseId, alreadyEnrolled: true });
  }

  const insertRes = await fetch(`${supabaseUrl}/rest/v1/enrollments`, {
    method: 'POST',
    headers: { ...headers, Prefer: 'return=minimal' },
    body: JSON.stringify({
      student_id: userId,
      course_id: courseId,
      is_active: true,
      enrolled_at: new Date().toISOString(),
    }),
  });
  if (!insertRes.ok) {
    console.error('[verify-apple-purchase] enrollment insert failed:', await insertRes.text());
    return json({ verified: false, error: 'Purchase received but enrollment failed. Please contact support.' }, 500);
  }

  return json({ verified: true, courseId });
});
