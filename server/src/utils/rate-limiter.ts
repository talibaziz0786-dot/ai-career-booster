/* ============================================================
   Simple fixed-window rate limiter

   Scoped to the new per-user AI provider settings routes.
   Existing routes are untouched.
============================================================ */

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAt: number;
}

export class FixedWindowRateLimiter {
  private readonly windows = new Map<
    string,
    { count: number; resetAt: number }
  >();

  constructor(
    private readonly maxRequests: number,
    private readonly windowMs: number
  ) {}

  consume(key: string): RateLimitResult {
    const now = Date.now();

    let window = this.windows.get(key);

    if (!window || now >= window.resetAt) {
      window = { count: 0, resetAt: now + this.windowMs };
      this.windows.set(key, window);
    }

    window.count += 1;

    return {
      allowed: window.count <= this.maxRequests,
      remaining: Math.max(0, this.maxRequests - window.count),
      resetAt: window.resetAt,
    };
  }
}

export const aiSettingsWriteRateLimiter = new FixedWindowRateLimiter(
  15,
  60_000
);

export const aiSettingsTestRateLimiter = new FixedWindowRateLimiter(
  5,
  60_000
);