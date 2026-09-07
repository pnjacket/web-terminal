import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { NoteEditor } from '../notes.js';

function makeEditor() {
  const editor = new NoteEditor('sess-1', () => 'my-session');
  // Invariant storage order: newest tab is unshifted to the FRONT.
  editor.data = {
    tabs: [
      { id: 'b', name: 'second', content: 'BBB', readonly: false },
      { id: 'a', name: 'first', content: 'AAA', readonly: true },
    ],
    activeTabId: 'b',
  };
  return editor;
}

describe('OUT-NOTES-EXPORT shape', () => {
  let clicks, createdUrls, revokedUrls;

  beforeEach(() => {
    clicks = [];
    createdUrls = [];
    revokedUrls = [];
    URL.createObjectURL = vi.fn((blob) => {
      const url = `blob:mock/${createdUrls.length}`;
      createdUrls.push({ url, blob });
      return url;
    });
    URL.revokeObjectURL = vi.fn((url) => revokedUrls.push(url));
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function () {
      clicks.push({ href: this.href, download: this.download });
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  async function runExport() {
    const editor = makeEditor();
    editor.exportAll();
    expect(clicks).toHaveLength(1);
    const { blob } = createdUrls[0];
    const content = await new Promise((resolve) => {
      const fr = new FileReader();
      fr.onload = () => resolve(fr.result);
      fr.readAsText(blob);
    });
    return { filename: clicks[0].download, content };
  }

  it('filename is notes-{sessionName}-{yyyymmdd-HHmm}.md', async () => {
    const { filename } = await runExport();
    expect(filename).toMatch(/^notes-my-session-\d{8}-\d{4}\.md$/);
  });

  it('joins tabs oldest-first separated by a markdown hr line', async () => {
    const { content } = await runExport();
    expect(content).toBe('AAA\n\n---\n\nBBB');
  });

  it('declares the blob as text/markdown and revokes the URL', async () => {
    const editor = makeEditor();
    editor.exportAll();
    expect(createdUrls[0].blob.type).toBe('text/markdown');
    expect(revokedUrls).toEqual([createdUrls[0].url]);
  });

  it('falls back to the session id when the name getter returns null', async () => {
    const editor = new NoteEditor('sess-1', () => null);
    editor.data = { tabs: [{ id: 'a', name: 't', content: 'X', readonly: false }], activeTabId: 'a' };
    editor.exportAll();
    expect(clicks[0].download).toMatch(/^notes-sess-1-\d{8}-\d{4}\.md$/);
  });
});
