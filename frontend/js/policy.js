// Pure policy constants + functions for session behavior — extracted so the
// invariant guards (INV-SPLIT-CLAMP-15-85, INV-WS-RECONNECT-POLICY) and the
// reconnect budget constants are unit-testable without the DOM.

export const SPLIT_MIN_PCT = 15;
export const SPLIT_MAX_PCT = 85;
export const MAX_RECONNECT_ATTEMPTS = 10;
export const RECONNECT_BASE_MS = 1000;
export const RECONNECT_CAP_MS = 10000;

// clampSplitPct clamps a terminal/editor split percentage to [15, 85].
export function clampSplitPct(pct) {
  return Math.min(Math.max(pct, SPLIT_MIN_PCT), SPLIT_MAX_PCT);
}

// reconnectDelayMs returns the exponential backoff delay (capped at 10s)
// for a given attempt count.
export function reconnectDelayMs(attempts) {
  return Math.min(RECONNECT_BASE_MS * Math.pow(2, attempts), RECONNECT_CAP_MS);
}
