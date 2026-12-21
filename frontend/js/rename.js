// Shared in-place rename control (CONTROL-RENAME, STATE-RENAME, A11Y-RENAME),
// used by the landing rows and the session page's status bar.
//
// Everything is built with DOM APIs: the name reaches the page only through
// textContent and input.value, never through HTML markup (INV-XSS-ESCAPE-HTML).

import { checkSessionName } from './policy.js';

export const RENAME_MESSAGES = {
  required: 'Name is required',
  tooLong: 'Name is too long',
  taken: 'Name already in use',
  gone: 'Session no longer exists',
  failed: 'Couldn’t rename — try again',
};

let instanceCount = 0;

function clientError(error) {
  if (error === 'required') return RENAME_MESSAGES.required;
  if (error === 'too-long') return RENAME_MESSAGES.tooLong;
  return null;
}

// mountRenameControl renders the name, its pencil button and the (hidden)
// field into host, and returns a handle:
//   setExternalName(name) — the name changed elsewhere (list refresh, renamed
//     frame); shown at once when idle, kept for Escape while the field is open.
//   isEditing() — true while the field is open (editing, saving or error).
//   getName() — the name the control currently holds.
//   state() — 'idle' | 'editing' | 'saving' | 'error'.
// Callbacks: onRenamed(name) after a 200; onGone() after a 404;
// onLayoutChange() whenever the field or its error appears or disappears.
export function mountRenameControl({
  host,
  sessionId,
  name,
  onRenamed = () => {},
  onGone = () => {},
  onLayoutChange = () => {},
  fetchFn = (...args) => fetch(...args),
}) {
  const id = ++instanceCount;
  let current = name;
  let state = 'idle';
  // The text and message of the last error, kept until the field closes: a
  // later blur with the same text shows the error again without a request.
  let lastError = null;

  host.classList.add('rename');

  const nameEl = document.createElement('span');
  nameEl.className = 'rename-name';
  nameEl.textContent = current;

  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'rename-btn';
  button.setAttribute('aria-label', 'Rename session');
  button.title = 'Rename session';
  button.textContent = '✎';

  const input = document.createElement('input');
  input.type = 'text';
  input.className = 'rename-input';
  input.hidden = true;
  input.setAttribute('autocomplete', 'off');
  input.setAttribute('enterkeyhint', 'done');

  const errorEl = document.createElement('div');
  errorEl.className = 'rename-error';
  errorEl.id = `rename-error-${id}`;
  errorEl.hidden = true;
  input.setAttribute('aria-describedby', errorEl.id);

  host.append(nameEl, button, input, errorEl);

  function setState(next) {
    state = next;
    host.dataset.renameState = next;
  }
  setState('idle');

  function showError(message) {
    errorEl.textContent = message;
    errorEl.hidden = false;
    setState('error');
    onLayoutChange();
  }

  function clearError() {
    if (errorEl.hidden) return;
    errorEl.textContent = '';
    errorEl.hidden = true;
    onLayoutChange();
  }

  function open() {
    if (state !== 'idle') return;
    lastError = null;
    input.value = current;
    input.readOnly = false;
    nameEl.hidden = true;
    button.hidden = true;
    input.hidden = false;
    setState('editing');
    // Layout first: the host may restyle its parents for the open field, and
    // focus should land once the field is in its final place.
    onLayoutChange();
    input.focus();
    input.select();
  }

  // close returns to idle. refocus moves focus to the pencil button (a save
  // or cancel by Enter/Escape); otherwise focus stays where the user put it.
  function close(refocus) {
    // Idle first, so a blur caused by hiding the field is ignored.
    setState('idle');
    lastError = null;
    nameEl.textContent = current;
    nameEl.hidden = false;
    button.hidden = false;
    errorEl.textContent = '';
    errorEl.hidden = true;
    if (refocus) button.focus();
    input.hidden = true;
    input.readOnly = false;
    onLayoutChange();
  }

  function fail(text, message) {
    lastError = { text, message };
    showError(message);
  }

  async function save(trigger) {
    if (state !== 'editing' && state !== 'error') return;
    const text = input.value;
    if (trigger === 'blur' && lastError && text === lastError.text) {
      showError(lastError.message);
      return;
    }
    const checked = checkSessionName(text);
    const predicted = clientError(checked.error);
    if (predicted) {
      fail(text, predicted);
      return;
    }
    if (checked.name === current) {
      close(trigger === 'enter');
      return;
    }

    setState('saving');
    input.readOnly = true;
    let resp = null;
    try {
      resp = await fetchFn(`/api/sessions/${encodeURIComponent(sessionId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: checked.name }),
      });
    } catch {
      resp = null;
    }

    if (resp && resp.ok) {
      let view = null;
      try { view = await resp.json(); } catch {}
      current = view && typeof view.name === 'string' ? view.name : checked.name;
      const refocus = trigger === 'enter' && document.activeElement === input;
      close(refocus);
      onRenamed(current);
      return;
    }

    input.readOnly = false;
    const status = resp ? resp.status : 0;
    if (status === 400) {
      fail(text, clientError(checkSessionName(text).error) || RENAME_MESSAGES.failed);
    } else if (status === 409) {
      fail(text, RENAME_MESSAGES.taken);
    } else if (status === 404) {
      fail(text, RENAME_MESSAGES.gone);
      onGone();
    } else {
      fail(text, RENAME_MESSAGES.failed);
    }
  }

  function cancel() {
    if (state !== 'editing' && state !== 'error') return;
    close(true);
  }

  button.addEventListener('click', open);

  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      save('enter');
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      cancel();
    }
  });

  input.addEventListener('input', () => {
    if (state === 'error') {
      setState('editing');
      clearError();
    }
  });

  input.addEventListener('blur', () => {
    save('blur');
  });

  return {
    setExternalName(next) {
      current = next;
      if (state === 'idle') nameEl.textContent = next;
    },
    isEditing() {
      return state !== 'idle';
    },
    getName() {
      return current;
    },
    state() {
      return state;
    },
  };
}
