import { describe, it, expect } from 'vitest';
import {
  SPLIT_MIN_PCT,
  SPLIT_MAX_PCT,
  MAX_RECONNECT_ATTEMPTS,
  RECONNECT_BASE_MS,
  RECONNECT_CAP_MS,
  clampSplitPct,
  reconnectDelayMs,
  SESSION_NAME_MAX,
  checkSessionName,
} from '../policy.js';

describe('INV-SPLIT-CLAMP', () => {
  it('clamps below 15 to 15', () => {
    expect(clampSplitPct(-10)).toBe(15);
    expect(clampSplitPct(0)).toBe(15);
    expect(clampSplitPct(14.9)).toBe(15);
  });

  it('clamps above 85 to 85', () => {
    expect(clampSplitPct(200)).toBe(85);
    expect(clampSplitPct(85.1)).toBe(85);
  });

  it('passes values inside the band through', () => {
    expect(clampSplitPct(15)).toBe(15);
    expect(clampSplitPct(50)).toBe(50);
    expect(clampSplitPct(85)).toBe(85);
  });

  it('exposes the band bounds', () => {
    expect(SPLIT_MIN_PCT).toBe(15);
    expect(SPLIT_MAX_PCT).toBe(85);
  });
});

describe('INV-WS-RECONNECT-POLICY', () => {
  it('exposes budget constants', () => {
    expect(MAX_RECONNECT_ATTEMPTS).toBe(10);
    expect(RECONNECT_BASE_MS).toBe(1000);
    expect(RECONNECT_CAP_MS).toBe(10000);
  });

  it('backs off exponentially', () => {
    expect(reconnectDelayMs(0)).toBe(1000);
    expect(reconnectDelayMs(1)).toBe(2000);
    expect(reconnectDelayMs(2)).toBe(4000);
    expect(reconnectDelayMs(3)).toBe(8000);
  });

  it('caps at 10s', () => {
    expect(reconnectDelayMs(4)).toBe(10000);
    expect(reconnectDelayMs(9)).toBe(10000);
    expect(reconnectDelayMs(100)).toBe(10000);
  });
});

describe('INV-SESSION-NAME-MAXLEN / -REQUIRED / -TRIM (client check)', () => {
  it('trims and accepts a normal name', () => {
    expect(checkSessionName('  build  ')).toEqual({ name: 'build', error: null });
  });

  it('rejects empty and whitespace-only names as required', () => {
    expect(checkSessionName('').error).toBe('required');
    expect(checkSessionName(' \t\n ').error).toBe('required');
    expect(checkSessionName(undefined).error).toBe('required');
  });

  it('counts code points, not UTF-16 units or bytes', () => {
    expect(SESSION_NAME_MAX).toBe(64);
    expect(checkSessionName('a'.repeat(64)).error).toBeNull();
    expect(checkSessionName('a'.repeat(65)).error).toBe('too-long');
    expect(checkSessionName('界'.repeat(64)).error).toBeNull();
    // An emoji is 2 UTF-16 units; 64 of them (128 units) is still within the limit.
    expect(checkSessionName('🙂'.repeat(64)).error).toBeNull();
    expect(checkSessionName('🙂'.repeat(65)).error).toBe('too-long');
  });

  it('measures the length after trimming', () => {
    expect(checkSessionName(`  ${'a'.repeat(64)}  `).error).toBeNull();
  });
});
