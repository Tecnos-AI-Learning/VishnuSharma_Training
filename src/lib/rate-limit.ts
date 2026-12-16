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

/** At most `max` events per key in any `windowMs` window (sliding). Used for assistant questions. */
export class WindowLimiter {
  private events = new Map<string, number[]>();

  constructor(
    private readonly max: number,
    private readonly windowMs: number,
  ) {}

  /** Records an event if allowed. Returns 0 if allowed, else milliseconds until the next one is. */
  take(key: string, now = Date.now()): number {
    const recent = (this.events.get(key) ?? []).filter((t) => now - t < this.windowMs);
    if (recent.length >= this.max) {
      this.events.set(key, recent);
      return recent[0] + this.windowMs - now;
    }
    recent.push(now);
    this.events.set(key, recent);
    return 0;
  }

  /** Gives an event back (e.g. when the assistant failed and the question wasn't answered). */
  refund(key: string) {
    this.events.get(key)?.pop();
  }
}

/** Questions per hire: generous for real use, but stops a runaway loop from using up the team's Claude usage. */
export const QUESTIONS_PER_WINDOW = 30;
export const QUESTION_WINDOW_MS = 60 * 60 * 1000;

const globalForLimiter = globalThis as unknown as { signInLimiter?: SignInLimiter; questionLimiter?: WindowLimiter };

export function getQuestionLimiter(): WindowLimiter {
  globalForLimiter.questionLimiter ??= new WindowLimiter(QUESTIONS_PER_WINDOW, QUESTION_WINDOW_MS);
  return globalForLimiter.questionLimiter;
}
export function getSignInLimiter(): SignInLimiter {
  globalForLimiter.signInLimiter ??= new SignInLimiter();
  return globalForLimiter.signInLimiter;
}
