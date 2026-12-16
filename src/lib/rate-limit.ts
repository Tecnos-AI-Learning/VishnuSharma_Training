// In-memory limit on failed sign-ins per email address. Enough for a single local server process;
// it resets when the server restarts.
export const MAX_FAILURES = 5;
export const LOCK_MS = 15 * 60 * 1000;

interface Entry {
  failures: number;
  firstAt: number;
}

export class SignInLimiter {
  private entries = new Map<string, Entry>();

  constructor(
    private readonly maxFailures = MAX_FAILURES,
    private readonly windowMs = LOCK_MS,
  ) {}

  private key(email: string) {
    return email.trim().toLowerCase();
  }

  /** Milliseconds until this email may try again, or 0 if it may try now. */
  retryAfter(email: string, now = Date.now()): number {
    const e = this.entries.get(this.key(email));
    if (!e) return 0;
    if (now - e.firstAt >= this.windowMs) {
      this.entries.delete(this.key(email));
      return 0;
    }
    return e.failures >= this.maxFailures ? e.firstAt + this.windowMs - now : 0;
  }

  recordFailure(email: string, now = Date.now()) {
    const k = this.key(email);
    const e = this.entries.get(k);
    if (!e || now - e.firstAt >= this.windowMs) this.entries.set(k, { failures: 1, firstAt: now });
    else e.failures++;
  }

  recordSuccess(email: string) {
    this.entries.delete(this.key(email));
  }
}

const globalForLimiter = globalThis as unknown as { signInLimiter?: SignInLimiter };
export function getSignInLimiter(): SignInLimiter {
  globalForLimiter.signInLimiter ??= new SignInLimiter();
  return globalForLimiter.signInLimiter;
}
