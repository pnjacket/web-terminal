export async function cleanupSessions(request) {
  const resp = await request.get('/api/sessions');
  const sessions = await resp.json();
  for (const s of sessions) {
    await request.delete(`/api/sessions/${s.id}`);
  }
}

export async function createSession(request, name) {
  const resp = await request.post('/api/sessions', { data: { name } });
  if (!resp.ok()) throw new Error(`createSession failed: ${resp.status()}`);
  return resp.json();
}

export function readTerminalBuffer(page) {
  return page.evaluate(() => {
    const term = window.__xterm;
    if (!term || !term._core || !term._core._bufferService) return '';
    const buf = term._core._bufferService.buffer;
    let out = '';
    for (let i = 0; i < term.rows; i++) {
      const line = buf.lines.get(i);
      if (line) out += line.translateToString(true) + '\n';
    }
    return out;
  });
}

export function uniqueName(prefix) {
  return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
}
