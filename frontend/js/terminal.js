// TerminalAdapter wraps xterm.js behind a stable interface.
// Swap this file to change the underlying terminal library.
export class TerminalAdapter {
  constructor(options = {}) {
    this._options = options;
    this._term = null;
    this._fitAddon = null;
    this._resizeCallback = null;
    this._resizeObserver = null;
    this._isAtBottom = true;
    this._savedViewportY = 0;
    this._scrollLock = false;
    this._scrollLockBtn = null;
    this._scrollLockInterval = null;
  }

  attach(element) {
    this._term = new Terminal({
      cursorBlink: true,
      fontSize: 14,
      fontFamily: 'Menlo, Monaco, "Courier New", monospace',
      theme: {
        background: '#000000',
      },
      allowProposedApi: true,
      ...this._options,
    });
    // E2E-STANDARD inspection hook: canvas terminals are not queryable via
    // the DOM; expose the instance so tests can read the buffer.
    if (typeof window !== 'undefined') window.__xterm = this._term;

    this._fitAddon = new FitAddon.FitAddon();
    this._term.loadAddon(this._fitAddon);
    this._term.loadAddon(new WebLinksAddon.WebLinksAddon());

    this._term.open(element);
    this._fitAddon.fit();

    // Track whether the user's viewport is at the bottom of the buffer.
    this._term.onScroll(() => this._updateIsAtBottom());
    this._term.onLineFeed(() => this._updateIsAtBottom());

    // Scroll-lock button: floating over the terminal container
    this._scrollLockBtn = document.createElement('button');
    this._scrollLockBtn.className = 'scroll-lock-btn';
    this._scrollLockBtn.title = 'Lock scroll to bottom';
    this._scrollLockBtn.textContent = '\u21E3';
    this._scrollLockBtn.addEventListener('click', () => this.toggleScrollLock());
    element.style.position = 'relative';
    element.appendChild(this._scrollLockBtn);

    this._resizeObserver = new ResizeObserver(() => {
      this._fitAddon.fit();
      if (this._resizeCallback) {
        this._resizeCallback(this._term.cols, this._term.rows);
      }
    });
    this._resizeObserver.observe(element);
  }

  write(data, callback) {
    if (this._term) {
      this._term.write(data, () => {
        if (this._scrollLock) this.scrollToBottom();
        if (callback) callback();
      });
    }
  }

  onData(callback) {
    if (this._term) {
      this._term.onData(callback);
    }
  }

  onResize(callback) {
    this._resizeCallback = callback;
    if (this._term) {
      this._term.onResize(({ cols, rows }) => callback(cols, rows));
    }
  }

  resize(cols, rows) {
    if (this._term) {
      this._term.resize(cols, rows);
    }
    if (this._fitAddon) {
      this._fitAddon.fit();
    }
  }

  focus() {
    if (this._term) {
      this._term.focus();
    }
  }

  _updateIsAtBottom() {
    if (!this._term) return;
    const buf = this._term.buffer.active;
    this._isAtBottom = buf.viewportY >= buf.baseY;
  }

  get isAtBottom() {
    return this._isAtBottom;
  }

  get viewportY() {
    if (!this._term) return 0;
    return this._term.buffer.active.viewportY;
  }

  saveViewportPosition() {
    if (this._term) {
      this._savedViewportY = this._term.buffer.active.viewportY;
    }
  }

  restoreViewportPosition() {
    if (this._term) {
      if (this._isAtBottom) {
        this._term.scrollToBottom();
      } else {
        this._term.scrollToLine(this._savedViewportY);
      }
    }
  }

  scrollToBottom() {
    if (this._term) {
      this._term.scrollToBottom();
      // xterm.js scrollToBottom() can silently fail during a render cycle.
      // Re-attempt on the next frame to catch those cases.
      requestAnimationFrame(() => {
        if (this._term) this._term.scrollToBottom();
      });
    }
  }

  toggleScrollLock(force) {
    this._scrollLock = force !== undefined ? force : !this._scrollLock;
    if (this._scrollLockBtn) {
      this._scrollLockBtn.classList.toggle('active', this._scrollLock);
      this._scrollLockBtn.title = this._scrollLock
        ? 'Scroll lock ON (click to unlock)'
        : 'Lock scroll to bottom';
    }
    if (this._scrollLock && this._term) {
      this.scrollToBottom();
      // Safety-net: poll every 150ms while scroll-lock is on.
      // Catches cases where xterm.js scrollToBottom() silently fails
      // (known upstream bug) during rapid output or resize.
      if (!this._scrollLockInterval) {
        this._scrollLockInterval = setInterval(() => {
          if (!this._scrollLock || !this._term) {
            clearInterval(this._scrollLockInterval);
            this._scrollLockInterval = null;
            return;
          }
          const buf = this._term.buffer.active;
          if (buf.viewportY < buf.baseY) {
            this._term.scrollToBottom();
          }
        }, 150);
      }
    } else if (this._scrollLockInterval) {
      clearInterval(this._scrollLockInterval);
      this._scrollLockInterval = null;
    }
  }

  get scrollLock() {
    return this._scrollLock;
  }

  dispose() {
    if (this._scrollLockInterval) {
      clearInterval(this._scrollLockInterval);
      this._scrollLockInterval = null;
    }
    if (this._resizeObserver) {
      this._resizeObserver.disconnect();
    }
    if (this._term) {
      this._term.dispose();
    }
  }
}
