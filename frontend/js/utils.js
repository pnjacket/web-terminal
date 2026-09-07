export function escapeHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function formatRelative(isoString) {
  const then = new Date(isoString);
  const diffMs = Date.now() - then.getTime();
  const diffSec = Math.floor(diffMs / 1000);
  if (diffSec < 60) return 'just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} minute${diffMin !== 1 ? 's' : ''} ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} hour${diffHr !== 1 ? 's' : ''} ago`;
  const diffDay = Math.floor(diffHr / 24);
  return `${diffDay} day${diffDay !== 1 ? 's' : ''} ago`;
}

const FOCUSABLE_SELECTOR =
  'a[href],button:not([disabled]),textarea:not([disabled]),input:not([disabled]),select:not([disabled]),[tabindex]:not([tabindex="-1"])';

// Traps Tab/Shift-Tab focus within `container` while an overlay is open
// (REQ-MODAL-CONTRACT keyboard inertness). Returns a release function that
// removes the listeners and restores focus to the previously focused element.
export function trapFocus(container) {
  const previously = document.activeElement;
  if (!container.hasAttribute('tabindex')) container.tabIndex = -1;

  const focusables = () =>
    Array.from(container.querySelectorAll(FOCUSABLE_SELECTOR))
      .filter((el) => el.style.display !== 'none' && !el.hidden);

  function onKeyDown(e) {
    if (e.key !== 'Tab') return;
    const items = focusables();
    if (items.length === 0) {
      e.preventDefault();
      container.focus();
      return;
    }
    const first = items[0];
    const last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }

  function onFocusIn(e) {
    if (!container.contains(e.target)) {
      const items = focusables();
      (items[0] || container).focus();
    }
  }

  container.addEventListener('keydown', onKeyDown);
  document.addEventListener('focusin', onFocusIn);
  (focusables()[0] || container).focus();

  return function release() {
    container.removeEventListener('keydown', onKeyDown);
    document.removeEventListener('focusin', onFocusIn);
    if (previously && typeof previously.focus === 'function') previously.focus();
  };
}
