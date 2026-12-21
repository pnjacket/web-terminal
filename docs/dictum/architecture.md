---
artifact: product-doc
role: concern
concern-id: architecture
behavior: core
trigger: always
in-scope-subaspects: [component-decomposition-responsibilities, component-interactions-data-flow, boundaries-isolation-model, logical-deployment-topology, technology-choices, cross-cutting-patterns, adr-register]
current-rung: contract-grade
status: published
version: 0.3.0
---

# Architecture — web-terminal

> Component structure, data flow, and the load-bearing build/deploy architecture. Highly code-recoverable; reverse-authored from `c544a3c`.

## Purpose & Scope

Two-plane architecture: a single Go HTTP/WS server binary (`backend/`) that owns all state and hosts the static frontend, and a browser app (`frontend/`) of plain ES modules (no bundler, no framework) served from that binary. This concern owns component decomposition (`COMPONENT-###`), the dependency/data-flow, the build-tag static strategy, and cross-cutting patterns.

## Non-goals / Out-of-scope

- `scalability-resilience-patterns` — **absent**: single-user, LAN-trusted; no horizontal scaling, queuing, or failover subject.
- **Frontend build pipeline** — **absent**: source is hand-written ES modules loaded directly via `<script type="module">`; no bundler/transpile step for app code (CodeMirror is pre-bundled at *vendor* time — see Integrations).
- **Framework / DI container** — **absent**: deliberately minimal; cross-module coupling rides `PATTERN-FACADE-GLOBALS` (accepted as-is) rather than a framework/DI layer.

## Requirements

- **REQ-COMPONENTS — see Contracts (`COMPONENT-###`, `PATTERN-###`).** Every component carries responsibility + owned interfaces + dependencies.
- **REQ-FLOW-SESSION-CREATE** — `SCREEN-LANDING` → `POST API-CREATE-SESSION` → `COMPONENT-API-SERVER` → `LIB-SESSION-MANAGER.Create` → `COMPONENT-PTY-HOST` spawns `bash --login` → returns `ENTITY-SESSION`.
- **REQ-FLOW-SESSION-RENAME** — `SCREEN-LANDING` or `SCREEN-SESSION` → `PATCH API-RENAME-SESSION` → `COMPONENT-API-SERVER` (decode, trim and validate the name — the one validation step shared with create: required, ≤ 64 code points) → `LIB-SESSION-MANAGER` rename (existence, then uniqueness check and name write as one step under the registry lock) → if a client is attached, the manager posts the new name to that client's control queue and the connection writer sends `EVT-WS-RENAMED` (`ADR-0005`) → returns `ENTITY-SESSION`. The PTY host is not involved.
- **REQ-FLOW-TERMINAL-IO** — browser `LIB-TERMINAL-ADAPTER` ⇄ `API-WS-SESSION` ⇄ PTY: input frames write to PTY; PTY output is appended to scrollback, fanned to the client `outChan`, and sent as output frames (see EVT in Interfaces). Drop-on-full is deliberate (ADR-0004).
- **REQ-FLOW-PRESETS** — `LIB-PRESET-UI` → `API-GET-PRESETS`/`API-PUT-PRESETS` → `LIB-PRESET-MANAGER` → atomic file at `CONFIG-PRESET-FILE`.
- **REQ-FLOW-NOTES** — `LIB-NOTE-EDITOR` reads/writes `ENTITY-NOTE-TAB` in localStorage; Send reaches the terminal only in-browser via window-global facades — no server involvement.
- **REQ-STATIC-SERVING** — same-origin serving of pages/assets from the binary; dev reads `../frontend` (build tag `dev`), prod embeds `static/` (`//go:embed`), which the build regenerates from `frontend/`. `frontend/` is the source of truth; `backend/static/` is git-ignored environment (see `[REVISIT]` build-consistency).
- **REQ-ISOLATION** — one process, one trust domain (the host/container user); every session is a child PTY of that user. No inter-process boundaries.

## Open Questions

- `[REVISIT]` **Backend `static/` build coupling** — static embedding requires `make copy-frontend`/`make build` (or Docker) before a non-`dev` build; otherwise `//go:embed static` fails at compile. See Quality's `make test` tag-mismatch smell. Consider committing a placeholder or adjusting the embed path.

(The window-global facade question is closed — adjudicated as-is and minted as `PATTERN-FACADE-GLOBALS`.)

## Dependencies & Cross-references

- Realizes `CAP-APP-HOSTING` (Product) via the static-serving topology.
- Components expose the `API-*`, `EVT-WS-*`, `LIB-*` contracts owned by Interfaces.
- Deployment topology lands in Operations (`ENV-DEV`, `ENV-PROD`, `CONFIG-*`).

## Examples / Worked scenarios

*WS attach with displacement:* browser B opens an existing session already attached to browser A → `handleWS` registers B as the client → `SetClient` closes A's `kickChan` → A receives `EVT-WS-DISPLACED` and stops reconnecting → B receives a scrollback replay (`EVT-WS-OUTPUT`) then the live pump.

## Design Decisions

| Decision | Rationale |
|---|---|
| Single binary hosts API + WS + static frontend | Zero-infrastructure deploy; one container; same-origin (no CORS). |
| No frontend framework / bundler | Keep the client inspectable and dependency-light; xterm + CodeMirror do the heavy lifting. |
| Build-tag static sourcing (`dev` vs embed) | Edit-and-reload frontend in dev; self-contained binary in prod. |
| In-process, in-memory session registry | Sessions are process-bound anyway (PTY children); no need for external state. |

## Contracts

Components (each: responsibility · owned interfaces · dependencies):

- `COMPONENT-API-SERVER` — HTTP/WS router + handlers (`backend/api/*`, chi). **Owns:** all HTTP/WS surface → realizes `API-*`, `EVT-WS-*`, `ROUTE-*`. **Deps →** `COMPONENT-SESSION-MGR`, `COMPONENT-PRESET-MGR`, `COMPONENT-STATIC-HOST`.
- `COMPONENT-SESSION-MGR` — in-memory session registry + lifecycle (`backend/session/manager.go`, `LIB-SESSION-MANAGER`). **Owns:** session CRUD incl. rename, name-uniqueness across create and rename, `ENTITY-SESSION`. **Deps →** `COMPONENT-PTY-HOST`.
- `COMPONENT-PTY-HOST` — PTY spawn/read/resize + per-session output fan-out (`backend/session/pty.go`, `DEP-GO-PTY`). **Owns:** scrollback write path (`INV-SCROLLBACK-CAP-1MB`), drop-on-full (`ADR-0004`). **Deps →** `DEP-GO-PTY` (external).
- `COMPONENT-PRESET-MGR` — preset store load/save/MRU + atomic persistence (`backend/preset/manager.go`, `LIB-PRESET-MANAGER`). **Owns:** `ENTITY-PRESET-STORE`, `INV-MRU-*`, `INV-PRESETS-ATOMIC-WRITE`. **Deps →** filesystem at `CONFIG-PRESET-FILE`.
- `COMPONENT-STATIC-HOST` — static/page serving from the binary (`static_dev.go`/`static_prod.go`, wired in `routes.go`). **Owns:** `CAP-APP-HOSTING` realization, `ROUTE-*`. **Deps →** build tag (`dev`→`os.DirFS`, prod→`//go:embed static`).
- `COMPONENT-FRONTEND-TERMINAL` — terminal UI (`frontend/js/terminal.js`, `LIB-TERMINAL-ADAPTER`) over xterm. **Owns:** viewport/scroll-lock. **Deps →** `DEP-XTERM`(+fit/web-links), `PATTERN-FACADE-GLOBALS` (publishes `pasteToTerminal`/`focusTerminal`).
- `COMPONENT-FRONTEND-APP` — page/bootstrap (`index.html`/`landing.js`, `session.html`/`session.js`). **Owns:** WS reconnect policy (`INV-WS-RECONNECT-POLICY`), split clamp (`INV-SPLIT-CLAMP`), the facade publish point, and `CONTROL-RENAME` as one shared frontend module used by both pages. **Deps →** `COMPONENT-FRONTEND-TERMINAL`, `COMPONENT-FRONTEND-PRESETS`, `COMPONENT-FRONTEND-NOTES` (wires all three); `API-*`.
- `COMPONENT-FRONTEND-NOTES` — notes editor (`frontend/js/notes.js`, `LIB-NOTE-EDITOR`) over CodeMirror. **Owns:** localStorage note model, `INV-NOTE-*`. **Deps →** `DEP-CODEMIRROR`, `PATTERN-FACADE-GLOBALS` (**consumes** the terminal facade by name).
- `COMPONENT-FRONTEND-PRESETS` — preset popup/editor (`frontend/js/presets.js`, `LIB-PRESET-UI`). **Owns:** preset CRUD flows, `INV-XSS-ESCAPE-HTML` (via `utils.js`). **Deps →** `API-GET-PRESETS`/`PUT`/`USE`, `PATTERN-FACADE-GLOBALS` (`getSessionName`).

Cross-cutting patterns:

- `PATTERN-ERROR` — **the total error-handling contract (as-is, DocLevelup-codified).** **Server:** every handler error → `http.Error(w, <plain-text message>, <code>)`; status semantics are the contract surface (400 invalid body/empty name, 404 not-found incl. WS-handshake-to-missing-session, 409 name-conflict, 500 store/kill failures); chi's own 404/405 fall through to plain-text too (no default-HTML leak). **Client (single presentation surface — negotiation degenerates to *total & never console-only*):** mapped-code copy where meaning matters (409 → "that name already exists" in the modal), generic copy otherwise, and preset **save** failure reaches a user-visible element (`_showSaveError`) — the conforming exemplar. **The former read-failure defect is fixed:** read paths (`GET /api/sessions`) no longer `catch {}` into a silent empty list — failures surface a visible recoverable `#load-error` banner with Retry (`frontend/index.html`, `js/landing.js`; e2e-proven: aborted fetch → error element, Retry → recovers). Preset load failure likewise surfaces via the preset UI's visible error path where a store read precedes an edit. The fire-and-forget `/use` marks staying silent remain **acceptable** (non-critical telemetry, best-effort).
- `PATTERN-FACADE-GLOBALS` — cross-module browser coupling is via named `window` globals (`pasteToTerminal`, `focusTerminal`, `getSessionName`), published by `COMPONENT-FRONTEND-APP`/`terminal.js` and consumed by notes/presets. **As-is, accepted by decision** (closes the excavation `[REVISIT]`): the facade is a documented convention, not accidental; new cross-module calls ride named globals, never reach into another module's DOM directly. No refactor to ES-module imports is owed at single-author scale.

ADR register:

- `ADR-0001` — Persist presets to a single JSON file (atomic temp+rename, mode 0600) rather than a database. Context: tiny human-inspectable store, zero infra. Status: adopted.
- `ADR-0002` — Serve the frontend from the same Go binary (dev `os.DirFS` via `dev` build tag / prod `//go:embed static`). Context: one-container deploy, same-origin. Status: adopted. Consequence: `backend/static/` is generated from `frontend/`; it is git-ignored.
- `ADR-0003` — Represent the browser↔server terminal channel as a WebSocket with a typed JSON envelope (`{type,data(base64),cols,rows,name}`) in **both** directions. Context: multiplex input/output/resize/lifecycle on one connection; base64 keeps binary PTY bytes JSON-safe. Status: adopted. **[REVISIT]** — SPEC.md claims server→client is raw UTF-8 bytes; code proves otherwise (envelope both ways). Doc superseded by this set.
- `ADR-0004` — Drop live output on a full `outChan` rather than applying back-pressure to the PTY read loop. Context: a stalled/slow WS client must never block PTY reads or the session. Status: adopted (interview-confirmed deliberate). Consequence: best-effort live liveness; scrollback stays authoritative and replay heals on reconnect (see `INV-SCROLLBACK-CAP-1MB`, `EVT-WS-OUTPUT`).
- `ADR-0005` — Carry session control messages (`EVT-WS-RENAMED`) on a per-client control queue separate from the PTY output queue, drained by the same connection writer. Context: `ADR-0004` drops output when the client falls behind, and a rename must not be lost that way; the existing displacement signal fires once and carries no data. Decision: capacity one, newest replaces any pending message (only the latest name matters); never blocks the rename request. Status: accepted. Consequence: a client that disconnects or is displaced with a message pending loses it (the queue is replaced with the new client's) and re-reads the name from `API-LIST-SESSIONS` on reattach.

## Acceptance criteria

**Contract-grade self-assessment** (bar: components w/ responsibility+owned-interfaces+dependencies · specified cross-cutting patterns incl. total error handling · ADRs · explicit boundaries):

- Components: 9 × `COMPONENT-###` each with responsibility, owned interfaces, and explicit dependency edges ✓ (this pass).
- Boundaries: `REQ-ISOLATION` — one process, one trust domain; frontend↔backend split is the only logical boundary (same-origin, no CORS); `PATTERN-FACADE-GLOBALS` names the one cross-module coupling channel ✓.
- Cross-cutting patterns specified concretely: `PATTERN-ERROR` (total, as-is) and `PATTERN-FACADE-GLOBALS` ✓ — an implementer places new code (which component? which error path? which facade call?) without guessing.
- ADRs: `ADR-0001`–`ADR-0005` (context/status/consequences) ✓.
- **Residuals:** **none** — the former `PATTERN-ERROR` read-failure defect is fixed (landing banner + preset popup/editor visible failure states, unit + e2e proven); `ADR-0002` static-build item resolved (Makefile `-tags dev` landed, Quality `REQ-LOCAL-GATE`). The pattern now fully matches the code.
