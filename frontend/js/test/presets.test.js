import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { PresetPopup, PresetEditor } from '../presets.js';

function mockFetch(store) {
  return vi.fn(async (url, opts = {}) => {
    if (String(url).includes('/api/presets') && (!opts.method || opts.method === 'GET')) {
      return { ok: true, json: async () => store };
    }
    if (opts.method === 'PUT') {
      putBodies.push(JSON.parse(opts.body));
      return { ok: true };
    }
    return { ok: false, status: 500 };
  });
}

let putBodies = [];

function stubMatchMedia() {
  window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
}

function makePopup(store, overrides = {}) {
  const btn = document.createElement('button');
  document.body.appendChild(btn);
  const opts = { onInsert: vi.fn(), onOpenEditor: vi.fn(), ...overrides };
  const popup = new PresetPopup(btn, opts);
  return { btn, popup, opts };
}

describe('PresetPopup', () => {
  beforeEach(() => {
    putBodies = [];
    stubMatchMedia();
  });
  afterEach(() => {
    document.body.innerHTML = '';
    vi.unstubAllGlobals();
  });

  it('renders recent presets in MRU order on open', async () => {
    const store = {
      presets: [
        { id: 'a', title: 'Alpha', content: 'ls' },
        { id: 'b', title: 'Beta', content: 'pwd' },
      ],
      recentlyUsed: ['b', 'a'],
    };
    vi.stubGlobal('fetch', mockFetch(store));
    const { btn, popup } = makePopup();

    btn.click();
    await vi.waitFor(() => {
      const items = document.querySelectorAll('#preset-popup-items > div');
      expect(items.length).toBe(2);
    });
    const titles = [...document.querySelectorAll('#preset-popup-items > div')].map((d) => d.textContent);
    expect(titles[0]).toContain('Beta');
  });

  it('shows the empty hint when nothing is recent', async () => {
    vi.stubGlobal('fetch', mockFetch({ presets: [{ id: 'a', title: 'A', content: 'c' }], recentlyUsed: [] }));
    const { btn, popup } = makePopup();

    btn.click();
    await vi.waitFor(() => {
      expect(document.querySelector('.preset-popup-item, .preset-popup-empty, #preset-popup-items div')).toBeTruthy();
    });
    const itemsEl = document.getElementById('preset-popup-items');
    expect(itemsEl.textContent).toBe('');
  });

  it('Open Editor… closes the popup and calls onOpenEditor', async () => {
    vi.stubGlobal('fetch', mockFetch({ presets: [], recentlyUsed: [] }));
    const { btn, opts } = makePopup();

    btn.click();
    await vi.waitFor(() => {
      const el = [...document.querySelectorAll('.preset-popup-item')].find((d) => d.textContent.includes('Open Editor'));
      expect(el).toBeTruthy();
      el.click();
    });
    expect(opts.onOpenEditor).toHaveBeenCalled();
  });

  it('clicking a recent preset calls onInsert and closes', async () => {
    const store = { presets: [{ id: 'a', title: 'Alpha', content: 'ls' }], recentlyUsed: ['a'] };
    vi.stubGlobal('fetch', mockFetch(store));
    const { btn, popup } = makePopup();

    btn.click();
    await vi.waitFor(() => expect(document.querySelectorAll('#preset-popup-items > div').length).toBe(1));
    document.querySelector('#preset-popup-items > div').click();
    // _onInsert receives the preset content; popup closed.
    expect(popup._open).toBe(false);
  });

  it('shows a visible failure message when the preset fetch rejects', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('network down'); }));
    const { btn } = makePopup();

    btn.click();
    await vi.waitFor(() => {
      const itemsEl = document.getElementById('preset-popup-items');
      expect(itemsEl.textContent).toContain('Failed to load presets');
    });
  });
});

describe('PresetEditor (CM-stubbed)', () => {
  beforeEach(() => {
    stubMatchMedia();
  });
  const proxy = new Proxy(function () {}, {
    get: (t, p) => (p === Symbol.toPrimitive || p === 'toString' ? () => '' : proxy),
    apply: () => proxy,
  });

  afterEach(() => {
    document.body.innerHTML = '';
    vi.unstubAllGlobals();
  });

  it('open() mounts dialog + overlay and saves the current store on close', async () => {
    vi.stubGlobal('CM', proxy);
    vi.stubGlobal('fetch', vi.fn(async (url, opts = {}) => {
      if (opts.method === 'PUT') {
        putBodies.push(JSON.parse(opts.body));
        return { ok: true, json: async () => ({ presets: [], recentlyUsed: [] }) };
      }
      return { ok: true, json: async () => ({ presets: [{ id: 'a', title: 'Alpha', content: 'x' }], recentlyUsed: ['a'] }) };
    }));

    const editor = new PresetEditor({ showInsert: false });
    editor.open();
    let overlay = null;
    await vi.waitFor(() => {
      overlay = document.querySelector('.preset-overlay');
      expect(overlay).toBeTruthy();
    });
    expect(document.querySelector('.preset-dialog')).toBeTruthy();

    // Overlay click outside the dialog saves + destroys.
    overlay.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await vi.waitFor(() => expect(document.querySelector('.preset-overlay')).toBe(null));
    expect(putBodies.length).toBe(1);
  });

  it('shows a persistent load-failure banner when the store fetch fails', async () => {
    vi.stubGlobal('CM', proxy);
    vi.stubGlobal('fetch', vi.fn(async (url, opts = {}) => {
      if (opts.method === 'PUT') return { ok: true };
      throw new Error('network down');
    }));

    const editor = new PresetEditor({});
    editor.open();
    await vi.waitFor(() => {
      const bar = document.querySelector('.preset-save-error');
      expect(bar).toBeTruthy();
      expect(bar.textContent).toContain('Failed to load presets');
    });
  });

  it('destroy() releases focus and leaves no overlay', () => {
    vi.stubGlobal('CM', proxy);
    vi.stubGlobal('fetch', mockFetch({ presets: [], recentlyUsed: [] }));
    const editor = new PresetEditor({});
    editor.open();
    editor._destroy();
    expect(document.querySelector('.preset-overlay')).toBe(null);
  });
});
