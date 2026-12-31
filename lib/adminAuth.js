import crypto from 'crypto';

const SECRET = process.env.NEXTAUTH_SECRET;
if (!SECRET) {
  console.error('CRITICAL: NEXTAUTH_SECRET is not set. Admin auth will not work.');
}
const TOKEN_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

/**
 * Create an HMAC-signed admin token with an embedded expiry.
 * Format: base64(payload).hmac-sha256-hex
 */
export function signAdminToken() {
  const payload = JSON.stringify({
    role: 'admin',
    iat: Date.now(),
    exp: Date.now() + TOKEN_TTL_MS,
  });
  const signature = crypto
    .createHmac('sha256', SECRET)
    .update(payload)
    .digest('hex');
  return `${Buffer.from(payload).toString('base64url')}.${signature}`;
}

/**
 * Verify an HMAC-signed admin token.
 * Returns true only if the signature is valid and the token hasn't expired.
 */
export function verifyAdminToken(token) {
  if (!token || typeof token !== 'string') return false;

  const dotIndex = token.indexOf('.');
  if (dotIndex === -1) return false;

  const payloadB64 = token.slice(0, dotIndex);
  const signature = token.slice(dotIndex + 1);
  if (!payloadB64 || !signature) return false;

  let payloadStr;
  try {
    payloadStr = Buffer.from(payloadB64, 'base64url').toString();
  } catch {
    return false;
  }

  // Timing-safe comparison to prevent timing attacks.
  const expected = crypto
    .createHmac('sha256', SECRET)
    .update(payloadStr)
    .digest('hex');

  if (expected.length !== signature.length) return false;
  if (!crypto.timingSafeEqual(Buffer.from(signature, 'hex'), Buffer.from(expected, 'hex'))) {
    return false;
  }

  try {
    const data = JSON.parse(payloadStr);
    if (!data.exp || data.exp < Date.now()) return false;
    return data.role === 'admin';
  } catch {
    return false;
  }
}
