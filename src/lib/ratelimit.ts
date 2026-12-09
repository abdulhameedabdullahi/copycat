import { NextRequest } from "next/server";

interface Window {
  count: number;
  resetAt: number;
}

class IpRateLimiter {
  private readonly windows = new Map<string, Window>();
  private readonly limit: number;
  private readonly windowMs: number;

  constructor(limit: number, windowMs: number) {
    this.limit = limit;
    this.windowMs = windowMs;
    // Prune stale entries every window
    const timer = setInterval(() => {
      const now = Date.now();
      for (const [ip, w] of this.windows) {
        if (now > w.resetAt) this.windows.delete(ip);
      }
    }, windowMs);
    // Don't prevent process exit
    if (typeof timer === "object" && "unref" in timer) (timer as NodeJS.Timeout).unref();
  }

  check(ip: string): { ok: true } | { ok: false; retryAfter: number } {
    const now = Date.now();
    let w = this.windows.get(ip);

    if (!w || now > w.resetAt) {
      w = { count: 1, resetAt: now + this.windowMs };
      this.windows.set(ip, w);
      return { ok: true };
    }

    if (w.count >= this.limit) {
      return { ok: false, retryAfter: Math.ceil((w.resetAt - now) / 1000) };
    }

    w.count++;
    return { ok: true };
  }
}

// 20 requests per minute per IP across protected endpoints
export const ipLimiter = new IpRateLimiter(20, 60_000);

export function getClientIp(req: NextRequest): string {
  return (
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    req.headers.get("x-real-ip") ??
    "127.0.0.1"
  );
}
