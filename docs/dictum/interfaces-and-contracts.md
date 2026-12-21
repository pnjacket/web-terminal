---
artifact: product-doc
role: concern
concern-id: interfaces-and-contracts
behavior: core
trigger: always
in-scope-subaspects: [http-rpc-api-surface, event-surface, library-sdk-surface, ui-entrypoints, error-model-catalog]
current-rung: contract-grade
status: published
version: 0.3.0
---

# Interfaces & Contracts — web-terminal

> The HTTP API, the WebSocket event surface, the browser-internal library facades, page routes, and the (mixed) error model. Fully code-recoverable; reverse-authored from `c544a3c`. This concern OWNS the `API-*`, `ROUTE-*`, `EVT-WS-*`, `LIB-*`, `OUT-*` registers; other docs reference these by ID.

## Purpose & Scope

Every externally-observable interface of web-terminal. Same-origin HTTP JSON API (9 endpoints) + 3 page/static routes; one WebSocket endpoint carrying a typed 6-message envelope; internal browser module facades (`LIB-*`, the swappable seams a client is built on); one emitted document (`OUT-NOTES-EXPORT`). Substrates (entities, invariants) are owned by Domain & Data and referenced here.

## Non-goals / Out-of-scope

- `cli-surface` — **absent**: single server binary, env-only config, no CLI (trait fact).
- `pagination-filtering-rate-limit-conventions` — **absent**: single-user; session/preset collections are small and returned whole.
- `versioning-compatibility` — **absent**: no API version scheme; client and server are shipped and deployed together (same binary/host), so there is no independent-versioned consumer to stay compatible with.

## Requirements

- **REQ-API** — the nine endpoints registered in `routes.go` behave as catalogued in Contracts (methods, paths, request/response shapes, status codes).
- **REQ-EVT** — the WS channel carries exactly the six envelope types; unknown message `type` from a client is **silently ignored** — **adjudicated as-is (DocLevelup): silent-ignore of unknown/undecodable frames IS the event-surface contract** (forward-compat + fail-safe on a trusted channel; rationale owner-ratified, the excavation assumption closed). No error/NAK frame exists or is owed.
- **REQ-LIB** — `LIB-TERMINAL-ADAPTER` is the designated swappable seam isolating the app from xterm. **Public surface = the realized method set** (DocLevelup close of Smell S-8's open question: the documented 13-member set below *is* the contract; growth is deliberate, SPEC §8's original 6 are superseded).
- **REQ-ERROR** — error model per **`PATTERN-ERROR`** (Architecture): server-side **plain-text `http.Error` + status-code semantics** (contract-confirmed as-is), catalog under Contracts (`ERR-###`); the *unify-to-JSON-envelope* idea stays a non-binding enhancement notion, not as-built ambiguity. The partial `usePreset` response is contract (below).
- **REQ-STATIC** — static assets under `/vendor/*`, `/css/*`, `/js/*`; `/` and `/session/{id}` serve the two HTML pages.

## Open Questions

- None open. WS ping/pong (30s/60s — `ws.go:15-20`) adjudicated **internal tuning, not a consumer contract** (liveness semantics are the contract; intervals are noted under implementation detail only). LIB-TERMINAL-ADAPTER surface + unknown-frame handling closed under REQ-LIB / REQ-EVT.

## Dependencies & Cross-references

- Request/response bodies reference `ENTITY-SESSION`, `ENTITY-PRESET`, `ENTITY-PRESET-STORE` (Domain).
- Enforcement invariants cross-referenced: `INV-WS-SESSION-MUST-EXIST`, `INV-SESSION-NAME-*`, `INV-MRU-*`, `INV-RESIZE-POSITIVE-DIMS`.
- Static-serving realization: `COMPONENT-STATIC-HOST` (Architecture), `ROUTE_*`.
- `OUT-NOTES-EXPORT` realized by `LIB-NOTE-EDITOR`.

## Examples / Worked scenarios

*Terminal keystroke → output:* user types `ls` → adapter `onData` → `{type:"input", data:"<base64 l>"}` → server base64-decodes, writes to PTY → bash output bytes appended to scrollback → framed as `{type:"output", data:"<base64>"}` → adapter writes into xterm.
*Rename while attached:* session `a1…` is open in a tab; from the landing page `PATCH /api/sessions/a1… {name:" deploy-v2 "}` → name trimmed to `deploy-v2`, unique → 200 with the updated Session → the attached tab receives `{type:"renamed", name:"deploy-v2"}` and retitles itself; the landing row that sent the rename shows the new name from the 200 response at once (other open landing pages pick it up on their next refresh). A second `PATCH` with the same name → 200, nothing changes, no message is sent.
*Connect flow:* `GET /api/sessions` list → `POST /api/sessions {name}` (201 + Session) → open `WS /api/sessions/{id}/ws` → receive `output` replay + pump → `GET /session/{id}` already loaded the page; adapter attaches.

## Design Decisions

| Decision | Rationale |
|---|---|
| JSON envelope with base64 `data` in both directions | One JSON frame schema multiplexes all message kinds and JSON-safes binary PTY data (`ADR-0003`). |
| Unknown message types ignored, not rejected | Forward-compat: a newer client's extra types don't kill an older server. Rationale owner-ratified. |
| Rename is `PATCH` on the session resource, last write wins | Only one mutable field exists; a partial update keeps id-addressed URLs stable, and a single-operator tool needs no version check. |
| Rename pushes `renamed` to the attached client; others catch up by reading the list | One client per session means one push target; a tab that missed the push re-reads the name on every (re)attach. |
| Pages served as static files, id parsed client-side | Session id in `/session/{id}` is read by `session.js` from `location.pathname`; the server route always returns `session.html`. |

## Contracts

HTTP API surface:

| ID | Method & Path | Request | Success | Errors |
|---|---|---|---|---|
| `API-LIST-SESSIONS` | `GET /api/sessions` | — | 200 `[]ENTITY-SESSION` | — |
| `API-CREATE-SESSION` | `POST /api/sessions` | `{name}` | 201 `ENTITY-SESSION` | 400 bad/empty name; 409 name taken (`INV-SESSION-NAME-UNIQUE`); 500 |
| `API-RENAME-SESSION` | `PATCH /api/sessions/{id}` | `{name}` | 200 `ENTITY-SESSION` | 400 bad body / bad name; 404 unknown id; 409 name taken (`INV-SESSION-NAME-UNIQUE`) |
| `API-KILL-SESSION` | `DELETE /api/sessions/{id}` | — | 204 | 404 unknown id |
| `API-WS-SESSION` | `GET /api/sessions/{id}/ws` (WS upgrade) | upgrade | 101 → envelope | 404 unknown session pre-upgrade (`INV-WS-SESSION-MUST-EXIST`) |
| `API-GET-PRESETS` | `GET /api/presets` | — | 200 `ENTITY-PRESET-STORE` | — |
| `API-PUT-PRESETS` | `PUT /api/presets` | `ENTITY-PRESET-STORE` (full replace) | 200 updated full store | 400 bad JSON; 500 save fail |
| `API-USE-PRESET` | `POST /api/presets/{id}/use` | — | 200 `{"recentlyUsed":[…]}` (partial — Smell S-5); unknown id → silent 200 | 500 write fail |
| `API-HEALTHZ` | `GET /healthz` | — | 200 `ok` (minted with the health slice — Observability `TELEMETRY-HEALTH`; compose healthcheck drives it) | — |

Contract-grade detail per element (projection = exact wire fields/names; ownership = `COMPONENT` · served `CAP`):

- `API-LIST-SESSIONS` — req: none. 200 projects **`[{id, name, created_at, last_active, connected}]`** (all five `ENTITY-SESSION` fields, snake_case, no withholding); empty store = `[]` (never null). No side-effects; idempotent. Owner: `COMPONENT-API-SERVER` · `CAP-SESSION-MGMT`.
- `API-CREATE-SESSION` — req `{name}` **required; empty-value semantics: trim, then `""` → 400; > 64 Unicode code points → 400** (`INV-SESSION-NAME-MAXLEN`) — as-built (handler trims with `strings.TrimSpace` and rejects empty-after-trim, closing the old `== ""` quirk): guards + regressions **landed** (`backend/api/sessions.go`, `TestCreateSessionWhitespaceName`/`NameTrimmed`/`NameMaxLen`; Domain `INV-SESSION-NAME-TRIM`, `INV-SESSION-NAME-MAXLEN`). Bound: ≤64 chars canonical at `INV-SESSION-NAME-MAXLEN` (Domain; server guard **in place** — 400-path now proves the bound). Pre: name ∉ active set; post: session running, persisted-in-registry, child PTY spawned. 201 projects the 5-field Session. Side-effect: process spawn. Idempotent: no (409 rerun). Owner: `COMPONENT-API-SERVER`→`COMPONENT-SESSION-MGR` · `CAP-SESSION-MGMT`.
- `API-RENAME-SESSION` — path `{id}`; req `{name}` **required** (string). Name rules identical to create: trim, then `""` → 400; > 64 Unicode code points → 400 (`INV-SESSION-NAME-TRIM`, `INV-SESSION-NAME-REQUIRED`, `INV-SESSION-NAME-MAXLEN`); held by another active session → 409 (`INV-SESSION-NAME-UNIQUE`). Malformed JSON or a non-string `name` → 400 `ERR-BODY-INVALID`; a missing `name` or `name: null` reads as `""` → 400 `ERR-NAME-INVALID` (same as create). Error precedence: body → name validity → existence → uniqueness. Pre: session `{id}` active (created or attached). Post: `name` = trimmed request name; every other field and the running session unchanged (`INV-SESSION-RENAME-PRESERVES`). 200 projects the 5-field Session (same shape as create). Side-effects: if a client is attached, it receives `EVT-WS-RENAMED`; none otherwise; nothing persisted. Same-name rename → 200, no change, no event. Idempotent: yes. Concurrency: last write wins between renames of one session; uniqueness is atomic across all creates and renames. Authz: none (`SEC-AUTHZ-NONE`). Owner: `COMPONENT-API-SERVER`→`COMPONENT-SESSION-MGR` · `CAP-SESSION-MGMT`.
- `API-KILL-SESSION` — path `{id}`; pre: exists. Side-effects: PTY killed, WS client gets `closed`. Idempotent: no (2nd → 404). Post: absent from registry. Owner: as above · `CAP-SESSION-MGMT`.
- `API-WS-SESSION` — upgrade gate only (envelope below). 404 pre-upgrade for unknown id (no handshake for ghosts). Side-effect: prior client displaced. Owner: `COMPONENT-API-SERVER` · `CAP-SESSION-MGMT`.
- `API-GET-PRESETS` — req: none. 200 projects **`{presets:[{id,title,content}], recentlyUsed:[id…]}`** (all fields of `ENTITY-PRESET-STORE`; nil-normalized to `[]`). Owner: `COMPONENT-API-SERVER`→`COMPONENT-PRESET-MGR` · `CAP-PRESET-MGMT`.
- `API-PUT-PRESETS` — req = full store (same wire shape as GET). Optionality: **omitted/`null` arrays normalize to `[]`** (Save nil-guard); unknown/recentlyUsed-IDs-dropped-by-filter is **empty-value = "clear these references"**, not an error. Bounds: `presets` — no count/content limit (trusted single operator); `recentlyUsed` ≤10 canonical `INV-MRU-CAP` — **ratified semantics: `PUT` is full-store replace** (owner decision — PUT path enforces filter-EXISTING but deliberately not CAP; a client may write the MRU list directly, trusted single-operator tool; not a defect, no hardening owed) — see Domain invariant. Postconditions: file == body (filtered); returns 200 **updated full store** (server-normalized — may differ from body via filter/nil-norm). Idempotent: yes. Owner: `COMPONENT-API-SERVER`→`COMPONENT-PRESET-MGR` · `CAP-PRESET-MGMT`.
- `API-USE-PRESET` — path `{id}`; **unknown id → silent 200** (`INV-MRU-SILENT-NONEXISTENT` as-is). 200 projects **`{recentlyUsed:[id…]}`** — *partial by design* (Smell S-5 recorded; contract-confirmed). Side-effect: store write. Owner: as above · `CAP-PRESET-MGMT`.

**Identifier-format (validator bar, from Domain):** all `{id}` params are **UUIDv4 canonical lowercase**. Server validation is **registry/store lookup**, format-agnostic — never rejects a well-formed v4 (matches or 404s), cannot false-accept (§ single-tab local trust); no regex validator exists or is required. Client mints per Domain §identity.

Error catalog (`ERR-###`, server-side half of `PATTERN-ERROR`; plain-text body = exact message):

| ID | Status · message (exact bytes) | Raised by | Forced-by (tier) |
|---|---|---|---|
| `ERR-BODY-INVALID` | 400 `invalid request body` | create-session decode; rename-session decode; presets PUT decode | HTTP integration: POST/PUT malformed body (`sessions_test.go`, `presets_test.go`) — **in place** ✓; PATCH malformed / non-string name (`TestRenameSessionBadBody`) ✓ |
| `ERR-NAME-INVALID` | 400 `invalid session name` | create-session and rename-session trim/reject + `INV-SESSION-NAME-MAXLEN` guard | integration: `TestCreateSessionEmptyName` / `WhitespaceName` / `NameMaxLen` + `NameMaxLenCodePoints` ✓ (create); `TestRenameSessionInvalidName` ✓ (rename) |
| `ERR-NAME-CONFLICT` | 409 `session name already in use` | create-session; rename-session | integration: create ×2 same name (`TestCreateSessionConflict`), rename to a taken name (`TestRenameSessionConflict`) ✓ |
| `ERR-SESSION-NOT-FOUND` | 404 `session not found` | kill; rename; WS handshake | integration: DELETE/GET unknown uuid ✓ (`TestWSNotFound`); PATCH unknown uuid (`TestRenameSessionNotFound`) ✓ |
| `ERR-CREATE-FAILED` | 500 `failed to create session` | create-session (PTY/spawn failure) | **in place** — fault-injected failing spawn fn (`errors_test.go TestErrorCreateSession500`) ✓ |
| `ERR-KILL-FAILED` | 500 `failed to kill session` | kill | no automated proof; **accept** (rare path: kill fails only if the PTY fd is already dead; pattern-uniform) |
| `ERR-PRESET-SAVE-FAILED` | 500 `failed to save presets` | PUT | **in place** — fault-injected unwritable preset path (`errors_test.go TestErrorPutPresets500`) ✓ |
| `ERR-MARK-USED-FAILED` | 500 `failed to update recently used` | use | no automated proof; **accept** (same write path as `ERR-PRESET-SAVE-FAILED`, already proven there) |
| `ERR-ROUTE-NOT-FOUND` | 404 `404 page not found` (chi default — plain text, **no framework HTML leak** — total ✓) | chi NotFound | **in place** — `errors_test.go TestErrorRouteNotFound404` asserts status + plain-text (no HTML) ✓ |
| `ERR-METHOD-NOT-ALLOWED` | 405 *(chi default plain text)* | chi MethodNotAllowed | **in place** — DELETE/PUT method-varietal (`errors_test.go TestErrorMethodNotAllowed405`) ✓ |

Client-side total rule + the read-failure fix (visible landing error banner replacing the silent `catch {}`) live in `PATTERN-ERROR` (Architecture — owned once, referenced here; **landed**). The name-bound 400 is cataloged above as `ERR-NAME-INVALID` (minted with the MAXLEN/trim guard slice — one shared message for empty-after-trim and >64, matching the shared handler branch as-built).

Page / static routes:

| ID | Path | Behavior |
|---|---|---|
| `ROUTE-LANDING-PAGE` | `GET /` | Serve `index.html` bytes directly (bypasses index-redirect). |
| `ROUTE-SESSION-PAGE` | `GET /session/{id}` | Serve `session.html` (id resolved client-side). |
| `ROUTE-STATIC-ASSETS` | `GET /vendor/*`,`/css/*`,`/js/*` | Serve static assets from embedded/dir FS. |

WebSocket event envelope — all frames `{type, data?, cols?, rows?, name?}`; `data` is **base64** both directions; `name` is a plain JSON string. Realized by one dispatcher (`coverage.curated.EVT`). **Connection authorization (event-surface parity, asserted explicitly): none** — no handshake credential, no per-resource subscribe check; any client reaching the origin may attach to any session id (the trusted-network posture owned by Security, restated here as a checkable absence, not an omission). **Envelope-wide failure behavior:** undecodable JSON → frame silently dropped (adjudicated, REQ-EVT); server write failure → conn closed (client reconnect+replay heals). **Internal tuning, not contract:** ping 30s / pong deadline 60s.

| ID | Direction | Shape | Behavior |
|---|---|---|---|
| `EVT-WS-INPUT` | client→server | `{type:"input", data:base64}` | base64-decode (invalid → skip frame) → write to PTY; PTY write error closes conn. |
| `EVT-WS-RESIZE` | client→server | `{type:"resize", cols, rows}` | applied only if `cols>0 && rows>0` (`INV-RESIZE-POSITIVE-DIMS`). |
| `EVT-WS-OUTPUT` | server→client | `{type:"output", data:base64}` | scrollback replay on attach, then live PTY pump; drop-on-full if client `outChan` full (`ADR-0004`). |
| `EVT-WS-CLOSED` | server→client | `{type:"closed"}` | bash exited (`session done`) → notify, close conn; client shows "Session ended". |
| `EVT-WS-DISPLACED` | server→client | `{type:"displaced"}` | a new client attached → previous one told to stop reconnecting (`INV-CLIENT-SINGLETON-KICK`). |
| `EVT-WS-RENAMED` | server→client | `{type:"renamed", name:string}` | sent once to the attached client after a rename that changed the name; `name` = the new trimmed name. Not sent for a same-name rename, not replayed on attach, and not delivered to displaced or disconnected clients — those read the name from `API-LIST-SESSIONS` on (re)attach. A lost frame is healed the same way. Delivery rides its own queue, never dropped by output back-pressure (`ADR-0005`); a pending frame is discarded when its client is displaced. It may arrive before the scrollback replay on attach; order relative to `output` frames is not guaranteed. The browser client ignores server frame types it does not know, so a client that predates this frame keeps working. |

Library facades (browser/app-internal swappable seams):

- `LIB-TERMINAL-ADAPTER` — `frontend/js/terminal.js:TerminalAdapter`; isolates all xterm usage. Methods (realized set, `[REVISIT]` grown past SPEC §8's 6): `attach(el)`, `write(data,cb?)`, `onData(cb)`, `onResize(cb)`, `resize(c,r)`, `focus()`, `dispose()`, `scrollToBottom()`, `toggleScrollLock(force?)`, `saveViewportPosition()`, `restoreViewportPosition()`, getters `isAtBottom`, `viewportY`, `scrollLock`. Deps: `DEP-XTERM`, `DEP-XTERM-FIT`, `DEP-XTERM-WELINKS`.
- `LIB-UTILS` — `frontend/js/utils.js`: `escapeHtml(str)`, `formatRelative(iso)`. `formatRelative` serves landing/session rendering; `escapeHtml` enforces `INV-XSS-ESCAPE-HTML` on any `innerHTML` path (session names reach the DOM as text, never markup).
- `LIB-NOTE-EDITOR` — `frontend/js/notes.js:NoteEditor`: `init`, `switchTab`, `sendContent`, `copyContent`, `exportAll`, `deleteCurrent`, `deleteAllReadonly`, `prependContent`. Depends on `DEP-CODEMIRROR`; realizes `ENTITY-NOTE-TAB`, `OUT-NOTES-EXPORT`, `INV-NOTE-*`. `[REVISIT]` couples to the terminal via `window` globals (Smell S-7).
- `LIB-PRESET-UI` — `frontend/js/presets.js`: `PresetPopup`, `PresetEditor`. Talks to `API-GET-PRESETS`, `API-PUT-PRESETS`, `API-USE-PRESET`.
- `LIB-SESSION-MANAGER` — `backend/session/manager.go` (server-side service facade; see Architecture `COMPONENT-SESSION-MGR`).
- `LIB-PRESET-MANAGER` — `backend/preset/manager.go` (server-side; see `COMPONENT-PRESET-MGR`).

> `LIB-SESSION-MANAGER` and `LIB-PRESET-MANAGER` are server-internal service facades (see Architecture `COMPONENT-SESSION-MGR` / `COMPONENT-PRESET-MGR`); they are bound to their `manager.go` types so behavior changes surface as drift.

Emitted document:

- `OUT-NOTES-EXPORT` — client-downloaded Markdown (`NoteEditor.exportAll`): filename `notes-{sessionName}-{yyyymmdd-HHmm}.md` (session name via the facade getter, fallback session id; `:` stripped for filename safety); body = all tabs **oldest-first** (tab array reversed — code-commented intent) joined by `\n\n---\n\n` (empty tabs include their empty content — content verbatim, no front-matter); MIME `text/markdown`; ordering + separator are the versionable surface consumers (the operator's own saved files) may rely on. asserted: `frontend/js/test/notes-export.test.js` (filename pattern, oldest-first join, MIME, revoke) + e2e download assertion (`session.spec.js`).

## Acceptance criteria

**Contract-grade self-assessment** (bar: every element signature + typed I/O projection + optionality/empty-value + total error catalog + pre/postconditions + side-effects + owner + served CAP; event-surface parity incl. subscription authz; validators honor Domain id format; canonical single bounds; OUT-schema for emitted doc):

- HTTP elements ×9: concrete projections (`[{id,name,created_at,last_active,connected}]`, full store, partial `{recentlyUsed}`), optionality/empty-value semantics incl. the whitespace-trim decision (**landed**), side-effects/idempotency, owner+CAP ✓.
- Error catalog `ERR-###` ×10 — total (app + framework rows, no leak path), each with Forced-by(tier); eight rows in place ✓ incl. the fault-injected 500-paths + 405 (`errors_test.go`); `ERR-KILL-FAILED`/`ERR-MARK-USED-FAILED` carry explicit **accept** dispositions (proven sibling write path; pattern-uniform) — no open obligations; client-half total rule fixed once in `PATTERN-ERROR`.
- Event surface ×6: projections + failure behavior + explicit authz assertion ("none — trusted network") ✓; ping/pong demoted to implementation note ✓.
- Id-format: UUIDv4 (Domain-owned) with lookup-based validator rationale ✓. Bounds stated once each (`INV-SESSION-NAME-MAXLEN`, `INV-MRU-CAP` — the latter with its PUT-bypass honestly scoped ⚠ advisory).
- `OUT-NOTES-EXPORT`: field/section/order/separator contract complete; assertion **landed** (unit + e2e).
- Versioning: absent-scope (co-deployed client) — Non-goals, partition complete.
- **Residuals that do not lower the bar:** whitespace-trim fix + MAXLEN backend guard (defects, Delivery slice row 2); MRU-PUT full-store-replace semantics **ratified — not a defect**; owed proof tier (Quality's bind list, incl. `OUT-` and 405); the session-rename delta is built server-side (`API-RENAME-SESSION`, `EVT-WS-RENAMED`); the browser client handles `renamed` (proven end to end).
