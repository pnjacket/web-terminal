import { describe, it, expect, afterEach } from 'vitest';
import { trapFocus } from '../utils.js';

describe('trapFocus (REQ-MODAL-CONTRACT keyboard inertness)', () => {
  let release = null;
  let host = null;

  afterEach(() => {
    if (release) { release(); release = null; }
    if (host) { host.remove(); host = null; }
  });

  function buildOverlay() {
    host = document.createElement('div');
    const outsideBtn = document.createElement('button');
    outsideBtn.id = 'outside';
    const box = document.createElement('div');
    const a = document.createElement('button');
    const b = document.createElement('button');
    box.append(a, b);
    host.append(outsideBtn, box);
    document.body.appendChild(host);
    return { box, a, b, outsideBtn };
  }

  it('moves focus into the container on open', () => {
    const { box, a } = buildOverlay();
    release = trapFocus(box);
    expect(document.activeElement).toBe(a);
  });

  it('wraps Tab from last to first focusable', () => {
    const { box, a, b } = buildOverlay();
    release = trapFocus(box);
    b.focus();
    b.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
    expect(document.activeElement).toBe(a);
  });

  it('wraps Shift-Tab from first to last focusable', () => {
    const { box, a, b } = buildOverlay();
    release = trapFocus(box);
    a.focus();
    a.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true }));
    expect(document.activeElement).toBe(b);
  });

  it('pulls focus back when a tab outside the container receives focus', () => {
    const { box, a, outsideBtn } = buildOverlay();
    release = trapFocus(box);
    outsideBtn.focus();
    expect(box.contains(document.activeElement)).toBe(true);
  });

  it('release restores focus to the previously focused element', () => {
    const { box, outsideBtn } = buildOverlay();
    outsideBtn.focus();
    release = trapFocus(box);
    expect(document.activeElement).not.toBe(outsideBtn);
    release();
    release = null;
    expect(document.activeElement).toBe(outsideBtn);
  });
});
