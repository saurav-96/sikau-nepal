/**
 * In-memory sliding-window rate limiter for auth, directory lookup,
 * student activation, and passport QR resolution endpoints.
 */

const buckets = new Map();
const MAX_BUCKETS = 5000;

function pruneExpiredBuckets(now) {
  if (buckets.size <= MAX_BUCKETS) {
    return;
  }
  for (const [key, entry] of buckets.entries()) {
    if (entry.timestamps.length === 0 || now - entry.lastSeen > entry.windowMs) {
      buckets.delete(key);
    }
  }
}

export function getClientIp(request) {
  if (!request || !request.headers) {
    return 'local';
  }
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0].trim();
    if (first) {
      return first;
    }
  }
  const realIp = request.headers.get('x-real-ip');
  if (realIp && realIp.trim()) {
    return realIp.trim();
  }
  return 'local';
}

/**
 * Checks and records an attempt under the given rate-limit key.
 * @param {string} key Unique scope key, e.g. `login:${ip}:${email}`
 * @param {{ maxAttempts?: number, windowMs?: number }} [options]
 * @returns {{ allowed: boolean, remaining: number, retryAfterSeconds: number, resetAt: number }}
 */
export function checkRateLimit(key, { maxAttempts = 10, windowMs = 60_000 } = {}) {
  const now = Date.now();
  pruneExpiredBuckets(now);

  const normalizedKey = String(key || 'anonymous');
  let entry = buckets.get(normalizedKey);
  if (!entry) {
    entry = { timestamps: [], windowMs, lastSeen: now };
    buckets.set(normalizedKey, entry);
  }

  const cutoff = now - windowMs;
  entry.timestamps = entry.timestamps.filter((ts) => ts > cutoff);
  entry.windowMs = windowMs;
  entry.lastSeen = now;

  if (entry.timestamps.length >= maxAttempts) {
    const oldest = entry.timestamps[0];
    const resetAt = oldest + windowMs;
    const retryAfterSeconds = Math.max(1, Math.ceil((resetAt - now) / 1000));
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds,
      resetAt,
    };
  }

  entry.timestamps.push(now);
  const resetAt = entry.timestamps[0] + windowMs;
  return {
    allowed: true,
    remaining: Math.max(0, maxAttempts - entry.timestamps.length),
    retryAfterSeconds: 0,
    resetAt,
  };
}

export function resetRateLimit(key) {
  buckets.delete(String(key || ''));
}

export function clearAllRateLimits() {
  buckets.clear();
}
