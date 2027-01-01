import "server-only";

// Separate from login attempts so an unopened setup cannot block admin login.
const state = globalThis as typeof globalThis & {
  setupLimit?: { attempts: number; resetAt: number; busy: boolean };
};

export function beginSetupAttempt() {
  const now = Date.now();
  const bucket = state.setupLimit ??= { attempts: 0, resetAt: now + 15 * 60_000, busy: false };
  if (bucket.resetAt <= now) { bucket.attempts = 0; bucket.resetAt = now + 15 * 60_000; }
  if (bucket.busy || bucket.attempts >= 10) {
    return { allowed: false as const, retryAfter: bucket.busy ? 5 : Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)) };
  }
  bucket.attempts += 1;
  bucket.busy = true;
  return { allowed: true as const, release: () => { bucket.busy = false; } };
}
