/**
 * In-memory sliding-window rate limiter.
 *
 * For production, swap with Redis (e.g. Upstash) for multi-instance
 * consistency. This implementation is single-process and resets on restart,
 * which is fine for dev and single-dyno deploys.
 */

const store = new Map();

/**
 * Check whether a request is within the rate limit.
 *
 * @param {string} key    Unique identifier (e.g. userId + endpoint).
 * @param {object} opts
 * @param {number} opts.windowMs  Window size in milliseconds (default 60 000).
 * @param {number} opts.max       Max requests per window (default 10).
 * @returns {{ allowed: boolean, remaining: number, retryAfter?: number }}
 */
export function checkRateLimit(key, { windowMs = 60_000, max = 10 } = {}) {
  const now = Date.now();
  const windowStart = now - windowMs;

  // Prune timestamps outside the current window.
  const timestamps = (store.get(key) || []).filter(t => t > windowStart);

  if (timestamps.length >= max) {
    const retryAfter = Math.ceil((timestamps[0] + windowMs - now) / 1000);
    store.set(key, timestamps);
    return { allowed: false, remaining: 0, retryAfter };
  }

  timestamps.push(now);
  store.set(key, timestamps);
  return { allowed: true, remaining: max - timestamps.length };
}

/**
 * Express-style rate-limit headers for a NextResponse.
 */
export function rateLimitHeaders(result, { windowMs = 60_000, max = 10 } = {}) {
  return {
    'X-RateLimit-Limit': String(max),
    'X-RateLimit-Remaining': String(result.remaining),
    ...(result.retryAfter ? { 'Retry-After': String(result.retryAfter) } : {}),
  };
}
