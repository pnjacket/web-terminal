import { describe, it, expect, afterEach, vi } from 'vitest';
import { mountRenameControl, RENAME_MESSAGES } from '../rename.js';

function response(status, body) {
  return { ok: status >= 200 && status < 300, status, json: async () => body };
}

// deferred returns a promise with its resolve exposed, so a test can hold a
// request in flight.
function deferred() {
  let resolve;
  const promise = new Promise((r) => { resolve = r; });
  return { promise, resolve };
}

const flush = () => new Promise((r) => setTimeout(r, 0));

let host = null;
let outside = null;

afterEach(() => {
  if (host) { host.remove(); host = null; }
  if (outside) { outside.remove(); outside = null; }
});

function mount(opts = {}) {
  host = document.createElement('div');
  outside = document.createElement('button');
  outside.textContent = 'outside';
  document.body.append(host, outside);
  const fetchFn = opts.fetchFn || vi.fn(async (url, init) =>
    response(200, { id: 's1', name: JSON.parse(init.body).name }));
  const onRenamed = vi.fn();
  const onGone = vi.fn();
  const onLayoutChange = vi.fn();
  const control = mountRenameControl({
    host, sessionId: 's1', name: opts.name ?? 'alpha',
    fetchFn, onRenamed, onGone, onLayoutChange,
  });
  const q = (sel) => host.querySelector(sel);
  return {
    control, fetchFn, onRenamed, onGone, onLayoutChange,
    nameEl: q('.rename-name'), button: q('.rename-btn'),
    input: q('.rename-input'), errorEl: q('.rename-error'),
  };
}

function key(el, k) {
  el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
}

function type(input, value) {
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

describe('CONTROL-RENAME idle', () => {
  it('shows the name and a pencil button named "Rename session" (A11Y-RENAME)', () => {
    const c = mount();
    expect(c.nameEl.textContent).toBe('alpha');
    expect(c.button.tagName).toBe('BUTTON');
    expect(c.button.getAttribute('aria-label')).toBe('Rename session');
    expect(c.input.hidden).toBe(true);
    expect(c.control.state()).toBe('idle');
  });

  it('renders the name as text, never markup (INV-XSS-ESCAPE-HTML)', () => {
    const c = mount({ name: '<img src=x onerror=alert(1)>' });
    expect(c.nameEl.textContent).toBe('<img src=x onerror=alert(1)>');
    expect(host.querySelector('img')).toBeNull();
    c.button.click();
    expect(c.input.value).toBe('<img src=x onerror=alert(1)>');
    expect(c.input.getAttribute('value')).toBeNull();
  });
});

describe('CONTROL-RENAME open', () => {
  it('swaps the name for a pre-filled, selected, focused field and hides the pencil', () => {
    const c = mount();
    c.button.click();
    expect(c.control.state()).toBe('editing');
    expect(c.input.hidden).toBe(false);
    expect(c.button.hidden).toBe(true);
    expect(c.nameEl.hidden).toBe(true);
    expect(c.input.value).toBe('alpha');
    expect(document.activeElement).toBe(c.input);
    expect(c.input.selectionStart).toBe(0);
    expect(c.input.selectionEnd).toBe(5);
    expect(c.input.hasAttribute('maxlength')).toBe(false);
    expect(c.onLayoutChange).toHaveBeenCalled();
  });

  it('associates the error text with the field (aria-describedby)', () => {
    const c = mount();
    expect(c.input.getAttribute('aria-describedby')).toBe(c.errorEl.id);
  });
});

describe('CONTROL-RENAME save', () => {
  it('Enter sends PATCH with the trimmed name, closes on 200 and refocuses the pencil', async () => {
    const c = mount();
    c.button.click();
    type(c.input, '  beta  ');
    key(c.input, 'Enter');
    await flush();
    expect(c.fetchFn).toHaveBeenCalledTimes(1);
    const [url, init] = c.fetchFn.mock.calls[0];
    expect(url).toBe('/api/sessions/s1');
    expect(init.method).toBe('PATCH');
    expect(JSON.parse(init.body)).toEqual({ name: 'beta' });
    expect(c.control.state()).toBe('idle');
    expect(c.nameEl.textContent).toBe('beta');
    expect(c.onRenamed).toHaveBeenCalledWith('beta');
    expect(document.activeElement).toBe(c.button);
  });

  it('shows the server\'s name after a 200', async () => {
    const fetchFn = vi.fn(async () => response(200, { id: 's1', name: 'server-name' }));
    const c = mount({ fetchFn });
    c.button.click();
    type(c.input, 'beta');
    key(c.input, 'Enter');
    await flush();
    expect(c.nameEl.textContent).toBe('server-name');
    expect(c.control.getName()).toBe('server-name');
  });

  it('blur saves and leaves focus where the user put it', async () => {
    const c = mount();
    c.button.click();
    type(c.input, 'beta');
    outside.focus();
    await flush();
    expect(c.fetchFn).toHaveBeenCalledTimes(1);
    expect(c.control.state()).toBe('idle');
    expect(document.activeElement).toBe(outside);
  });

  it('the same name (after trimming) closes without a request', async () => {
    const c = mount();
    c.button.click();
    type(c.input, ' alpha ');
    key(c.input, 'Enter');
    await flush();
    expect(c.fetchFn).not.toHaveBeenCalled();
    expect(c.control.state()).toBe('idle');
    expect(document.activeElement).toBe(c.button);
  });

  it('saving: field read-only, further saves and Escape ignored', async () => {
    const d = deferred();
    const fetchFn = vi.fn(() => d.promise);
    const c = mount({ fetchFn });
    c.button.click();
    type(c.input, 'beta');
    key(c.input, 'Enter');
    expect(c.control.state()).toBe('saving');
    expect(c.input.readOnly).toBe(true);
    key(c.input, 'Enter');
    key(c.input, 'Escape');
    outside.focus();
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(c.control.state()).toBe('saving');
    d.resolve(response(200, { id: 's1', name: 'beta' }));
    await flush();
    expect(c.control.state()).toBe('idle');
    expect(c.nameEl.textContent).toBe('beta');
  });
});

describe('CONTROL-RENAME cancel', () => {
  it('Escape restores the name without a request and refocuses the pencil', () => {
    const c = mount();
    c.button.click();
    type(c.input, 'beta');
    key(c.input, 'Escape');
    expect(c.fetchFn).not.toHaveBeenCalled();
    expect(c.control.state()).toBe('idle');
    expect(c.nameEl.textContent).toBe('alpha');
    expect(c.input.hidden).toBe(true);
    expect(c.button.hidden).toBe(false);
    expect(document.activeElement).toBe(c.button);
  });

  it('Escape restores the latest name after an external change', () => {
    const c = mount();
    c.button.click();
    type(c.input, 'typed');
    c.control.setExternalName('from-elsewhere');
    expect(c.input.value).toBe('typed');
    key(c.input, 'Escape');
    expect(c.nameEl.textContent).toBe('from-elsewhere');
  });
});

describe('CONTROL-RENAME errors', () => {
  it('empty after trimming → "Name is required", no request, field stays open', async () => {
    const c = mount();
    c.button.click();
    type(c.input, '   ');
    key(c.input, 'Enter');
    await flush();
    expect(c.fetchFn).not.toHaveBeenCalled();
    expect(c.control.state()).toBe('error');
    expect(c.errorEl.hidden).toBe(false);
    expect(c.errorEl.textContent).toBe(RENAME_MESSAGES.required);
    expect(c.input.value).toBe('   ');
    expect(document.activeElement).toBe(c.input);
  });

  it('over 64 code points → "Name is too long", no request; 64 emoji are allowed', async () => {
    const c = mount();
    c.button.click();
    type(c.input, 'a'.repeat(65));
    key(c.input, 'Enter');
    await flush();
    expect(c.fetchFn).not.toHaveBeenCalled();
    expect(c.errorEl.textContent).toBe(RENAME_MESSAGES.tooLong);
    type(c.input, '\u{1F600}'.repeat(64));
    key(c.input, 'Enter');
    await flush();
    expect(c.fetchFn).toHaveBeenCalledTimes(1);
  });

  it.each([
    [409, RENAME_MESSAGES.taken],
    [400, RENAME_MESSAGES.failed],
    [500, RENAME_MESSAGES.failed],
    [503, RENAME_MESSAGES.failed],
  ])('%i → its message, the field keeps the typed text', async (status, message) => {
    const fetchFn = vi.fn(async () => response(status, { error: 'x' }));
    const c = mount({ fetchFn });
    c.button.click();
    type(c.input, 'beta');
    key(c.input, 'Enter');
    await flush();
    expect(c.control.state()).toBe('error');
    expect(c.errorEl.textContent).toBe(message);
    expect(c.input.value).toBe('beta');
    expect(c.input.readOnly).toBe(false);
    expect(c.onGone).not.toHaveBeenCalled();
  });

  it('a network failure → "Couldn\'t rename — try again"', async () => {
    const fetchFn = vi.fn(async () => { throw new TypeError('network'); });
    const c = mount({ fetchFn });
    c.button.click();
    type(c.input, 'beta');
    key(c.input, 'Enter');
    await flush();
    expect(c.errorEl.textContent).toBe(RENAME_MESSAGES.failed);
  });

  it('404 → "Session no longer exists" and onGone', async () => {
    const fetchFn = vi.fn(async () => response(404, { error: 'session not found' }));
    const c = mount({ fetchFn });
    c.button.click();
    type(c.input, 'beta');
    key(c.input, 'Enter');
    await flush();
    expect(c.errorEl.textContent).toBe(RENAME_MESSAGES.gone);
    expect(c.onGone).toHaveBeenCalledTimes(1);
  });

  it('editing again clears the error', async () => {
    const c = mount();
    c.button.click();
    type(c.input, '');
    key(c.input, 'Enter');
    await flush();
    expect(c.control.state()).toBe('error');
    type(c.input, 'b');
    expect(c.control.state()).toBe('editing');
    expect(c.errorEl.hidden).toBe(true);
  });

  it('after an error, blur with the same text sends nothing and shows the error again', async () => {
    const fetchFn = vi.fn(async () => response(409, { error: 'taken' }));
    const c = mount({ fetchFn });
    c.button.click();
    type(c.input, 'beta');
    key(c.input, 'Enter');
    await flush();
    expect(fetchFn).toHaveBeenCalledTimes(1);
    type(c.input, 'betax');
    type(c.input, 'beta');
    expect(c.errorEl.hidden).toBe(true);
    outside.focus();
    await flush();
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(c.control.state()).toBe('error');
    expect(c.errorEl.textContent).toBe(RENAME_MESSAGES.taken);
    expect(c.input.hidden).toBe(false);
  });

  it('after an error, blur with different text saves again', async () => {
    const fetchFn = vi.fn()
      .mockResolvedValueOnce(response(409, { error: 'taken' }))
      .mockResolvedValueOnce(response(200, { id: 's1', name: 'gamma' }));
    const c = mount({ fetchFn });
    c.button.click();
    type(c.input, 'beta');
    key(c.input, 'Enter');
    await flush();
    type(c.input, 'gamma');
    outside.focus();
    await flush();
    expect(fetchFn).toHaveBeenCalledTimes(2);
    expect(c.control.state()).toBe('idle');
    expect(c.nameEl.textContent).toBe('gamma');
    expect(document.activeElement).toBe(outside);
  });
});

describe('CONTROL-RENAME external name', () => {
  it('updates the shown name when idle', () => {
    const c = mount();
    c.control.setExternalName('renamed-elsewhere');
    expect(c.nameEl.textContent).toBe('renamed-elsewhere');
  });

  it('leaves an open field and its typed text alone', () => {
    const c = mount();
    c.button.click();
    type(c.input, 'typed');
    c.control.setExternalName('renamed-elsewhere');
    expect(c.control.isEditing()).toBe(true);
    expect(c.input.value).toBe('typed');
    expect(c.control.getName()).toBe('renamed-elsewhere');
  });
});
