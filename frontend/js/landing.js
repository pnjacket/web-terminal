import { formatRelative, trapFocus } from '/js/utils.js';
import { PresetEditor } from '/js/presets.js';
import { checkSessionName } from '/js/policy.js';
import { mountRenameControl } from '/js/rename.js';

const tbody = document.getElementById('sessions-tbody');
const emptyState = document.getElementById('empty-state');
const newSessionBtn = document.getElementById('new-session-btn');
const modal = document.getElementById('modal');
const modalCancel = document.getElementById('modal-cancel');
const modalCreate = document.getElementById('modal-create');
const modalInput = document.getElementById('modal-input');
const modalError = document.getElementById('modal-error');
const loadError = document.getElementById('load-error');
const loadErrorRetry = document.getElementById('load-error-retry');

// Rows are keyed by session id and updated in place, so a refresh never
// rebuilds a row whose rename field is open (CONTROL-RENAME): the field and its
// typed text survive, other cells update, and a vanished session's row goes.
const rows = new Map();

function statusHtml(connected) {
  return connected
    ? '<span class="dot dot-connected" title="Connected">&#9679;</span> connected'
    : '<span class="dot dot-idle" title="Idle">&#9679;</span> idle';
}

function createRow(s) {
  const tr = document.createElement('tr');
  tr.dataset.sessionId = s.id;

  const nameTd = document.createElement('td');
  nameTd.dataset.label = 'Name';
  const createdTd = document.createElement('td');
  createdTd.dataset.label = 'Created';
  const activeTd = document.createElement('td');
  activeTd.dataset.label = 'Last Active';
  const statusTd = document.createElement('td');
  statusTd.dataset.label = 'Status';
  const actionsTd = document.createElement('td');

  const connectBtn = document.createElement('button');
  connectBtn.className = 'btn btn-connect';
  connectBtn.textContent = 'Connect';
  connectBtn.addEventListener('click', () => {
    window.open(`/session/${encodeURIComponent(s.id)}`, '_blank');
  });

  const killBtn = document.createElement('button');
  killBtn.className = 'btn btn-kill btn-danger';
  killBtn.textContent = 'Kill';
  killBtn.addEventListener('click', async () => {
    await fetch(`/api/sessions/${encodeURIComponent(s.id)}`, { method: 'DELETE' });
    loadSessions();
  });

  actionsTd.append(connectBtn, killBtn);
  tr.append(nameTd, createdTd, activeTd, statusTd, actionsTd);

  const nameHost = document.createElement('div');
  nameTd.append(nameHost);
  const rename = mountRenameControl({ host: nameHost, sessionId: s.id, name: s.name });
  return { tr, createdTd, activeTd, statusTd, rename };
}

function updateRow(row, s) {
  row.createdTd.textContent = formatRelative(s.created_at);
  row.activeTd.textContent = formatRelative(s.last_active);
  row.statusTd.innerHTML = statusHtml(s.connected);
  row.rename.setExternalName(s.name);
}

async function loadSessions() {
  let sessions = null;
  try {
    const resp = await fetch('/api/sessions');
    if (resp.ok) {
      sessions = await resp.json();
    }
  } catch {}

  if (!Array.isArray(sessions)) {
    loadError.style.display = 'block';
    emptyState.style.display = 'none';
    return;
  }
  loadError.style.display = 'none';

  // Sort by created_at descending
  sessions.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

  const live = new Set(sessions.map(s => s.id));
  for (const [id, row] of rows) {
    if (!live.has(id)) {
      row.tr.remove();
      rows.delete(id);
    }
  }

  // Place rows in order, moving a row only when it is out of place: moving a
  // row would take focus out of an open rename field.
  let ref = tbody.firstElementChild;
  for (const s of sessions) {
    let row = rows.get(s.id);
    if (!row) {
      row = createRow(s);
      rows.set(s.id, row);
    }
    updateRow(row, s);
    if (row.tr === ref) {
      ref = ref.nextElementSibling;
    } else {
      tbody.insertBefore(row.tr, ref);
    }
  }

  emptyState.style.display = sessions.length === 0 ? 'block' : 'none';
}

// Modal logic
let releaseModalTrap = null;

function openModal() {
  modalInput.value = '';
  modalError.textContent = '';
  modal.style.display = 'flex';
  releaseModalTrap = trapFocus(modal);
}

function closeModal() {
  modal.style.display = 'none';
  if (releaseModalTrap) {
    releaseModalTrap();
    releaseModalTrap = null;
  }
}

newSessionBtn.addEventListener('click', openModal);

modalCancel.addEventListener('click', closeModal);

modal.addEventListener('click', (e) => {
  if (e.target === modal) closeModal();
});

modalInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') modalCreate.click();
  if (e.key === 'Escape') closeModal();
});

modalCreate.addEventListener('click', async () => {
  const { name, error } = checkSessionName(modalInput.value);
  if (error === 'required') {
    modalError.textContent = 'Session name is required.';
    return;
  }
  if (error === 'too-long') {
    modalError.textContent = 'Name is too long.';
    return;
  }

  const resp = await fetch('/api/sessions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name }),
  });

  if (resp.status === 409) {
    modalError.textContent = 'A session with that name already exists.';
    return;
  }
  if (!resp.ok) {
    modalError.textContent = 'Failed to create session.';
    return;
  }

  const session = await resp.json();
  closeModal();
  window.open(`/session/${session.id}`, '_blank');
  loadSessions();
});

document.getElementById('presets-btn').addEventListener('click', () => {
  new PresetEditor({ showInsert: false }).open();
});

loadErrorRetry.addEventListener('click', loadSessions);

// Initial load + auto-refresh
loadSessions();
setInterval(loadSessions, 5000);
