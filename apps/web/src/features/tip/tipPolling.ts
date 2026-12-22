const FAST_POLL_MS = 1_000;
const SLOW_POLL_MS = 10_000;
const SLOW_AFTER_MS = 60_000;

export function isTrackingSlow(elapsedMs: number): boolean {
  return elapsedMs > SLOW_AFTER_MS;
}

export function nextPollDelayMs(elapsedMs: number): number {
  return isTrackingSlow(elapsedMs) ? SLOW_POLL_MS : FAST_POLL_MS;
}
