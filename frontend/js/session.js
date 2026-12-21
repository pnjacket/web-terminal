import { MAX_RECONNECT_ATTEMPTS, reconnectDelayMs, clampSplitPct } from '/js/policy.js';
import { formatRelative } from '/js/utils.js';
import { TerminalAdapter } from '/js/terminal.js';
import { mountRenameControl } from '/js/rename.js';

// Extract session id from URL path: /session/:id
const pathParts = window.location.pathname.split('/');
const sessionId = pathParts[pathParts.length - 1];
let currentSessionName = sessionId;
let sessionEnded = false;
let sessionDisplaced = false;
let pageUnloading = false;
let wsState = 'connected';   // 'connected' | 'reconnecting' | 'disconnected'
let lastSession = null;

if (!sessionId) {
  document.body.textContent = 'Invalid session URL.';
  throw new Error('Invalid session URL');
}

const statusBar = document.getElementById('status-bar');

// The status bar is built once and then updated in place, so an open rename
// field (CONTROL-RENAME) survives every refresh and socket state change.
let bar = null;

function statusHtml() {
  if (wsState === 'connected') {
    return '<span class="dot dot-connected" title="Connected">&#9679;</span> connected';
  }
  if (wsState === 'reconnecting') {
    return '<span class="dot dot-reconnecting" title="Reconnecting">&#9679;</span> reconnecting\u2026';
  }
  if (sessionDisplaced) {
    return '<span class="dot dot-disconnected" title="Displaced">&#9679;</span> opened in another tab';
  }
  return '<span class="dot dot-disconnected" title="Disconnected">&#9679;</span> disconnected';
}

function buildStatusBar(session) {
  const meta = document.createElement('div');
  meta.className = 'status-bar-meta';

  const nameHost = document.createElement('div');
  nameHost.className = 'status-bar-name';
  const span = (cls, text) => {
    const el = document.createElement('span');
    if (cls) el.className = cls;
    if (text) el.textContent = text;
    return el;
  };
  const created = span();
  const active = span();
  const status = span();
  const info = document.createElement('div');
  info.className = 'status-bar-info';
  info.append(
    span('status-bar-sep status-bar-name-sep', '|'), created,
    span('status-bar-sep', '|'), active,
    span('status-bar-sep', '|'), status,
  );
  meta.append(nameHost, info);

  const actions = document.createElement('div');
  actions.className = 'status-bar-actions';
  const reconnectBtn = document.createElement('button');
  reconnectBtn.className = 'btn btn-primary';
  reconnectBtn.id = 'status-reconnect-btn';
  reconnectBtn.textContent = 'Reconnect';
  reconnectBtn.addEventListener('click', () => {
    location.reload();
  });
  const killBtn = document.createElement('button');
  killBtn.className = 'btn btn-danger';
  killBtn.id = 'status-kill-btn';
  killBtn.textContent = 'Kill';
  killBtn.addEventListener('click', async () => {
    await fetch(`/api/sessions/${sessionId}`, { method: 'DELETE' });
    window.close();
    // Fallback: if tab wasn't opened by script, navigate home
    setTimeout(() => { window.location.href = '/'; }, 200);
  });
  actions.append(killBtn);

  statusBar.replaceChildren(meta, actions);

  const rename = mountRenameControl({
    host: nameHost,
    sessionId,
    name: session.name,
    onRenamed: applySessionName,
    onGone: endSession,
    // The bar grows to a second line while the field is open; the terminal
    // re-fits through its container's resize observer.
    onLayoutChange: () => {
      statusBar.classList.toggle('status-bar-editing', rename.isEditing());
      document.body.style.setProperty('--status-bar-height', `${statusBar.offsetHeight}px`);
    },
  });

  bar = { created, active, status, actions, reconnectBtn, rename };
}

function renderStatusBar(session) {
  lastSession = session;
  if (!bar) buildStatusBar(session);
  bar.created.textContent = `created ${formatRelative(session.created_at)}`;
  bar.active.textContent = `last active ${formatRelative(session.last_active)}`;
  bar.status.innerHTML = statusHtml();
  // The Reconnect button is in the bar only while disconnected (not displaced).
  const wantReconnect = wsState === 'disconnected' && !sessionDisplaced;
  if (wantReconnect && !bar.reconnectBtn.isConnected) {
    bar.actions.prepend(bar.reconnectBtn);
  } else if (!wantReconnect && bar.reconnectBtn.isConnected) {
    bar.reconnectBtn.remove();
  }
}

// applySessionName is the single place the page takes a new name: the list
// read on every attach, the periodic refresh, a renamed frame and this page's
// own rename. Whichever is applied last wins.
function applySessionName(name) {
  currentSessionName = name;
  document.title = name;
  if (bar) bar.rename.setExternalName(name);
}

function setWsState(state) {
  wsState = state;
  if (lastSession) renderStatusBar(lastSession);
}

// endSession shows the session-ended overlay and stops reconnecting.
function endSession() {
  if (sessionEnded) return;
  sessionEnded = true;
  document.getElementById('session-ended').style.display = 'flex';
  adapter.dispose();
  if (ws) ws.close();
}

async function loadStatus() {
  try {
    const resp = await fetch('/api/sessions');
    if (resp.ok) {
      const sessions = await resp.json();
      const session = sessions.find(s => s.id === sessionId);
      if (session) {
        renderStatusBar(session);
        applySessionName(session.name);
      }
    }
  } catch {
    // Non-fatal
  }
}

// Initial load + auto-refresh
await loadStatus();
setInterval(loadStatus, 5000);

// Attach terminal adapter
const container = document.getElementById('terminal-container');
const adapter = new TerminalAdapter();
adapter.attach(container);
adapter.focus();

// Track the current terminal size so we can resend it after a reconnect.
let lastSize = null;

// Register adapter event callbacks once — outside connect() to avoid
// accumulating duplicate xterm.js listeners on every reconnect.
adapter.onResize((cols, rows) => {
  lastSize = { cols, rows };
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({ type: 'resize', cols, rows }));
  }
});

adapter.onData((text) => {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({ type: 'input', data: btoa(text) }));
  }
});

window.getSessionName = () => currentSessionName;

window.focusTerminal = () => {
  adapter.focus();
};

window.pasteToTerminal = (text) => {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({ type: 'input', data: btoa(unescape(encodeURIComponent(text))) }));
  }
};

// WebSocket with auto-reconnect
let ws = null;
let reconnectAttempts = 0;
let hasConnectedOnce = false;
let replayDone = false;

function connect() {
  if (sessionEnded) return;
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  ws = new WebSocket(`${proto}//${window.location.host}/api/sessions/${sessionId}/ws`);
  // E2E-STANDARD hook: lets tests force a socket close to exercise reconnect.
  if (typeof window !== 'undefined') window.__ws = ws;

  ws.onopen = () => {
    reconnectAttempts = 0;
    setWsState('connected');
    // On reconnect, save viewport position then clear the terminal before
    // scrollback replay to avoid duplicating content that is already on screen.
    if (hasConnectedOnce) {
      adapter.saveViewportPosition();
      adapter.write('\x1b[H\x1b[2J\x1b[3J');
    }
    hasConnectedOnce = true;
    replayDone = false;
    // Re-read the name on every attach, after the socket is open, so a
    // rename made while detached is not missed (SCREEN-SESSION name source).
    loadStatus();
    // Resend current terminal size so the PTY matches after reconnect.
    if (lastSize) {
      ws.send(JSON.stringify({ type: 'resize', cols: lastSize.cols, rows: lastSize.rows }));
    }
  };

  ws.onmessage = (event) => {
    let msg;
    try {
      msg = JSON.parse(event.data);
    } catch {
      return;
    }

    if (msg.type === 'output') {
      const binary = atob(msg.data);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      if (!replayDone) {
        // First output message after connect is the scrollback replay.
        // Once xterm finishes processing it, restore the viewport position.
        replayDone = true;
        adapter.write(bytes, () => adapter.restoreViewportPosition());
      } else {
        adapter.write(bytes);
      }
    } else if (msg.type === 'displaced') {
      sessionDisplaced = true;
      setWsState('disconnected');
    } else if (msg.type === 'renamed') {
      if (typeof msg.name === 'string') applySessionName(msg.name);
    } else if (msg.type === 'closed') {
      endSession();
    }
  };

  ws.onclose = () => {
    if (!sessionEnded && !sessionDisplaced && !pageUnloading) {
      scheduleReconnect();
    }
  };

  ws.onerror = (err) => {
    console.error('WebSocket error:', err);
  };
}

function scheduleReconnect() {
  if (reconnectAttempts >= MAX_RECONNECT_ATTEMPTS) {
    setWsState('disconnected');
    return;
  }

  const delay = reconnectDelayMs(reconnectAttempts);
  reconnectAttempts++;
  setWsState('reconnecting');

  setTimeout(connect, delay);
}

connect();

// Resizable split (mouse + touch, horizontal + vertical)
const resizer = document.getElementById('resizer');
const layout = document.querySelector('.session-layout');
const mobileQuery = window.matchMedia('(max-width: 768px)');

function startResize() {
  const vertical = mobileQuery.matches;
  document.body.style.cursor = vertical ? 'row-resize' : 'col-resize';
  document.body.style.userSelect = 'none';
  resizer.classList.add('dragging');

  function onMove(clientX, clientY) {
    const rect = layout.getBoundingClientRect();
    if (vertical) {
      const pct = ((clientY - rect.top) / rect.height) * 100;
      layout.style.setProperty('--terminal-split-v', clampSplitPct(pct) + '%');
    } else {
      const pct = ((clientX - rect.left) / rect.width) * 100;
      layout.style.setProperty('--terminal-split', clampSplitPct(pct) + '%');
    }
  }

  function onMouseMove(e) { onMove(e.clientX, e.clientY); }
  function onTouchMove(e) { e.preventDefault(); onMove(e.touches[0].clientX, e.touches[0].clientY); }

  function onEnd() {
    document.body.style.cursor = '';
    document.body.style.userSelect = '';
    resizer.classList.remove('dragging');
    document.removeEventListener('mousemove', onMouseMove);
    document.removeEventListener('mouseup', onEnd);
    document.removeEventListener('touchmove', onTouchMove);
    document.removeEventListener('touchend', onEnd);
  }

  document.addEventListener('mousemove', onMouseMove);
  document.addEventListener('mouseup', onEnd);
  document.addEventListener('touchmove', onTouchMove, { passive: false });
  document.addEventListener('touchend', onEnd);
}

resizer.addEventListener('mousedown', (e) => { e.preventDefault(); startResize(); });
resizer.addEventListener('touchstart', (e) => { e.preventDefault(); startResize(); }, { passive: false });

// Editor toggle (collapse / expand)
const toggleBtn = document.getElementById('editor-toggle');

function updateToggleArrow() {
  const collapsed = layout.classList.contains('layout-collapsed');
  if (mobileQuery.matches) {
    toggleBtn.textContent = collapsed ? '\u25B4' : '\u25BE';
  } else {
    toggleBtn.textContent = collapsed ? '\u2039' : '\u203A';
  }
}

toggleBtn.addEventListener('click', () => {
  layout.classList.toggle('layout-collapsed');
  updateToggleArrow();
});

mobileQuery.addEventListener('change', updateToggleArrow);
updateToggleArrow();

window.addEventListener('beforeunload', () => {
  pageUnloading = true;
  if (ws) ws.close();
});
