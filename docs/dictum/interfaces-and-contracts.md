---
artifact: product-doc
role: concern
concern-id: interfaces-and-contracts
behavior: core
trigger: always
in-scope-subaspects: [http-rpc-api-surface, event-surface, library-sdk-surface, ui-entrypoints, error-model-catalog]
current-rung: contract-grade
status: published
version: 0.4.0
---

# Interfaces & Contracts — web-terminal

> The HTTP API, the WebSocket event surface, the browser-internal library facades, page routes, and the (mixed) error model. This concern OWNS the `API-*`, `ROUTE-*`, `EVT-WS-*`, `LIB-*`, `OUT-*` registers; other docs reference these by ID.

## Purpose & Scope

Every externally-observable interface of web-terminal. Same-origin HTTP JSON API (9 endpoints) + 3 page/static routes; one WebSocket endpoint carrying a typed 6-message envelope; internal browser module facades (`LIB-*`, the swappable seams a client is built on); one emitted document (`OUT-NOTES-EXPORT`). Substrates (entities, invariants) are owned by Domain & Data and referenced here.

## Non-goals / Out-of-scope

- `cli-surface` — **absent**: single server binary, env-only config, no CLI (trait fact).
- `pagination-filtering-rate-limit-conventions` — **absent**: single-user; session/preset collections are small and returned whole.
- `versioning-compatibility` — **absent**: no API version scheme; client and server are shipped and deployed together (same binary/host), so there is no independent-versioned consumer to stay compatible with.

## Requirements

- **REQ-API** — the nine endpoints the server registers behave as catalogued in Contracts (methods, paths, request/response shapes, status codes).
- **REQ-EVT** — the WS channel carries exactly the six envelope types; unknown message `type` from a client is **silently ignored** — **silent-ignore of unknown/undecodable frames IS the event-surface contract** (forward-compat + fail-safe on a trusted channel; owner decision). No error/NAK frame exists or is owed.
- **REQ-LIB** — `LIB-TERMINAL-ADAPTER` is the designated swappable seam isolating the app from xterm. **Public surface = the documented 13-member set below**; growth is deliberate.
- **REQ-ERROR** — error model per **`PATTERN-ERROR`** (Architecture): server-side **plain-text body + status-code semantics**, catalog under Contracts (`ERR-###`); the *unify-to-JSON-envelope* idea stays a non-binding enhancement notion. The partial use-preset response is contract (below).
- **REQ-STATIC** — static assets under `/vendor/*`, `/css/*`, `/js/*`; `/` and `/session/{id}` serve the two HTML pages.

## Open Questions

- None open. WS ping/pong intervals (30s/60s) are **internal tuning, not a consumer contract** (liveness semantics are the contract). The `LIB-TERMINAL-ADAPTER` surface and unknown-frame handling are settled under REQ-LIB / REQ-EVT.

## Dependencies & Cross-references

- Request/response bodies reference `ENTITY-SESSION`, `ENTITY-PRESET`, `ENTITY-PRESET-STORE` (Domain).
- Enforcement invariants cross-referenced: `INV-WS-SESSION-MUST-EXIST`, `INV-SESSION-NAME-*`, `INV-MRU-*`, `INV-RESIZE-POSITIVE-DIMS`.
- Static-serving realization: `COMPONENT-STATIC-HOST` (Architecture), `ROUTE-*`.
- Notes export: `OUT-NOTES-EXPORT` is realized by `LIB-NOTE-EDITOR`.

## Examples / Worked scenarios

*Terminal keystroke → output:* user types `ls` → the adapter's input subscription → `{type:"input", data:"<base64 l>"}` → server base64-decodes, writes to PTY → bash output bytes appended to scrollback → framed as `{type:"output", data:"<base64>"}` → adapter writes into xterm.
*Rename while attached:* session `a1…` is open in a tab; from the landing page `PATCH /api/sessions/a1… {name:" deploy-v2 "}` → name trimmed to `deploy-v2`, unique → 200 with the updated Session → the attached tab receives `{type:"renamed", name:"deploy-v2"}` and retitles itself; the landing row that sent the rename shows the new name from the 200 response at once (other open landing pages pick it up on their next refresh). A second `PATCH` with the same name → 200, nothing changes, no message is sent.
*Connect flow:* `GET /api/sessions` list → `POST /api/sessions {name}` (201 + Session) → open `WS /api/sessions/{id}/ws` → receive `output` replay + pump → `GET /session/{id}` already loaded the page; adapter attaches.

## Design Decisions

| Decision | Rationale |
|---|---|
| JSON envelope with base64 `data` in both directions | One JSON frame schema multiplexes all message kinds and JSON-safes binary PTY data (`ADR-0003`). |
| Unknown message types ignored, not rejected | Forward-compat: a newer client's extra types don't kill an older server. Owner decision. |
| Rename is `PATCH` on the session resource, last write wins | Only one mutable field exists; a partial update keeps id-addressed URLs stable, and a single-operator tool needs no version check. |
| Rename pushes `renamed` to the attached client; others catch up by reading the list | One client per session means one push target; a tab that missed the push re-reads the name on every (re)attach. |
| Pages served as static files, id parsed client-side | The session id in `/session/{id}` is read by the session page's script from the URL path; the server route always returns the session page. |

## Contracts

HTTP API surface:

| Method & Path | ID | Request | Success | Errors |
|---|---|---|---|---|
| `GET /api/sessions` | `API-LIST-SESSIONS` | — | 200 `[]ENTITY-SESSION` | — |
| `POST /api/sessions` | `API-CREATE-SESSION` | `{name}` | 201 `ENTITY-SESSION` | 400 bad/empty name; 409 name taken (`INV-SESSION-NAME-UNIQUE`); 500 |
| `PATCH /api/sessions/{id}` | `API-RENAME-SESSION` | `{name}` | 200 `ENTITY-SESSION` | 400 bad body / bad name; 404 unknown id; 409 name taken (`INV-SESSION-NAME-UNIQUE`) |
| `DELETE /api/sessions/{id}` | `API-KILL-SESSION` | — | 204 | 404 unknown id |
| `GET /api/sessions/{id}/ws` (WS upgrade) | `API-WS-SESSION` | upgrade | 101 → envelope | 404 unknown session pre-upgrade (`INV-WS-SESSION-MUST-EXIST`) |
| `GET /api/presets` | `API-GET-PRESETS` | — | 200 `ENTITY-PRESET-STORE` | — |
| `PUT /api/presets` | `API-PUT-PRESETS` | `ENTITY-PRESET-STORE` (full replace) | 200 updated full store | 400 bad JSON; 500 save fail |
| `POST /api/presets/{id}/use` | `API-USE-PRESET` | — | 200 `{"recentlyUsed":[…]}` (partial); unknown id → silent 200 | 500 write fail |
| `GET /healthz` | `API-HEALTHZ` | — | 200 `ok` | — |

Contract-grade detail per element (projection = exact wire fields/names; ownership = `COMPONENT` · served `CAP`):

- `API-LIST-SESSIONS` — req: none. 200 projects **`[{id, name, created_at, last_active, connected}]`** (all five `ENTITY-SESSION` fields, snake_case, no withholding); empty store = `[]` (never null). No side-effects; idempotent. Owner: `COMPONENT-API-SERVER` · `CAP-SESSION-MGMT`.
- `API-CREATE-SESSION` — req `{name}` **required; empty-value semantics: trim, then `""` → 400; > 64 Unicode code points → 400** (Domain `INV-SESSION-NAME-TRIM`, `INV-SESSION-NAME-REQUIRED`). Bound: ≤64 code points, canonical at `INV-SESSION-NAME-MAXLEN` (Domain), enforced server-side. Pre: name ∉ active set; post: session running, persisted-in-registry, child PTY spawned. 201 projects the 5-field Session. Side-effect: process spawn. Idempotent: no (409 rerun). Owner: `COMPONENT-API-SERVER`→`COMPONENT-SESSION-MGR` · `CAP-SESSION-MGMT`.
- `API-RENAME-SESSION` — path `{id}`; req `{name}` **required** (string). Name rules identical to create: trim, then `""` → 400; > 64 Unicode code points → 400 (`INV-SESSION-NAME-TRIM`, `INV-SESSION-NAME-REQUIRED`, `INV-SESSION-NAME-MAXLEN`); held by another active session → 409 (`INV-SESSION-NAME-UNIQUE`). Malformed JSON or a non-string `name` → 400 `ERR-BODY-INVALID`; a missing `name` or `name: null` reads as `""` → 400 `ERR-NAME-INVALID` (same as create). Error precedence: body → name validity → existence → uniqueness. Pre: session `{id}` active (created or attached). Post: `name` = trimmed request name; every other field and the running session unchanged (`INV-SESSION-RENAME-PRESERVES`). 200 projects the 5-field Session (same shape as create). Side-effects: if a client is attached, it receives `EVT-WS-RENAMED`; none otherwise; nothing persisted. Same-name rename → 200, no change, no event. Idempotent: yes. Concurrency: last write wins between renames of one session; uniqueness is atomic across all creates and renames. Authz: none (`SEC-AUTHZ-NONE`). Owner: `COMPONENT-API-SERVER`→`COMPONENT-SESSION-MGR` · `CAP-SESSION-MGMT`.
- `API-KILL-SESSION` — path `{id}`; pre: exists. Side-effects: PTY killed, WS client gets `closed`. Idempotent: no (2nd → 404). Post: absent from registry. Owner: as above · `CAP-SESSION-MGMT`.
- `API-WS-SESSION` — upgrade gate only (envelope below). 404 pre-upgrade for unknown id (no handshake for ghosts). Side-effect: prior client displaced. Owner: `COMPONENT-API-SERVER` · `CAP-SESSION-MGMT`.
- `API-GET-PRESETS` — req: none. 200 projects **`{presets:[{id,title,content}], recentlyUsed:[id…]}`** (all fields of `ENTITY-PRESET-STORE`; nil-normalized to `[]`). Owner: `COMPONENT-API-SERVER`→`COMPONENT-PRESET-MGR` · `CAP-PRESET-MGMT`.
- `API-PUT-PRESETS` — req = full store (same wire shape as GET). Optionality: **omitted/`null` arrays normalize to `[]`** on save; unknown/recentlyUsed-IDs-dropped-by-filter is **empty-value = "clear these references"**, not an error. Bounds: `presets` — no count/content limit (trusted single operator); `recentlyUsed` ≤10 canonical `INV-MRU-CAP` — **`PUT` is full-store replace** (owner decision — the PUT path enforces `INV-MRU-FILTER-EXISTING` but deliberately not the cap; a client may write the MRU list directly in a trusted single-operator tool; not a defect, no hardening owed) — see Domain invariant. Postconditions: file == body (filtered); returns 200 **updated full store** (server-normalized — may differ from body via filter/nil-norm). Idempotent: yes. Owner: `COMPONENT-API-SERVER`→`COMPONENT-PRESET-MGR` · `CAP-PRESET-MGMT`.
- `API-USE-PRESET` — path `{id}`; **unknown id → silent 200** (`INV-MRU-SILENT-NONEXISTENT`). 200 projects **`{recentlyUsed:[id…]}`** — *partial by design*. Side-effect: store write. Owner: as above · `CAP-PRESET-MGMT`.
- `API-HEALTHZ` — req: none. 200 with plain-text body `ok` whenever the process serves; no dependency or external probe gates it. Drives the compose healthcheck (Observability `TELEMETRY-HEALTH`). No side-effects; idempotent. Owner: `COMPONENT-API-SERVER`.

**Identifier-format (validator bar, from Domain):** all `{id}` params are **UUIDv4 canonical lowercase**. Server validation is **registry/store lookup**, format-agnostic — never rejects a well-formed v4 (matches or 404s), cannot false-accept (§ single-tab local trust); no regex validator exists or is required. Client mints per Domain §identity.

Error catalog (`ERR-###`, server-side half of `PATTERN-ERROR`; plain-text body = exact message):

| ID | Status · message (exact bytes) | Raised by | Forced-by (tier) |
|---|---|---|---|
| `ERR-BODY-INVALID` | 400 `invalid request body` | create-session decode; rename-session decode; presets PUT decode | HTTP integration: POST/PUT malformed body; PATCH malformed body / non-string name ✓ |
| `ERR-NAME-INVALID` | 400 `invalid session name` | create-session and rename-session trim/reject + `INV-SESSION-NAME-MAXLEN` guard | HTTP integration: empty, whitespace-only and over-long (bytes and code points) names on create; invalid names on rename ✓ |
| `ERR-NAME-CONFLICT` | 409 `session name already in use` | create-session; rename-session | HTTP integration: create twice with one name; rename to a taken name ✓ |
| `ERR-SESSION-NOT-FOUND` | 404 `session not found` | kill; rename; WS handshake | HTTP integration: DELETE, PATCH and WS handshake on an unknown uuid ✓ |
| `ERR-CREATE-FAILED` | 500 `failed to create session` | create-session (PTY/spawn failure) | HTTP integration with a fault-injected failing spawn ✓ |
| `ERR-KILL-FAILED` | 500 `failed to kill session` | kill | no automated proof; **accept** (rare path: kill fails only if the PTY fd is already dead; pattern-uniform) |
| `ERR-PRESET-SAVE-FAILED` | 500 `failed to save presets` | PUT | HTTP integration with a fault-injected unwritable preset path ✓ |
| `ERR-MARK-USED-FAILED` | 500 `failed to update recently used` | use | no automated proof; **accept** (same write path as `ERR-PRESET-SAVE-FAILED`, proven there) |
| `ERR-ROUTE-NOT-FOUND` | 404 `404 page not found` (chi default — plain text, **no framework HTML leak**) | chi's not-found handler | HTTP integration asserting status + plain text (no HTML) ✓ |
| `ERR-METHOD-NOT-ALLOWED` | 405 *(chi default plain text)* | chi's method-not-allowed handler | HTTP integration: DELETE/PUT on routes without those methods ✓ |

The client-side total rule, including the visible landing error banner on a failed read, lives in `PATTERN-ERROR` (Architecture — owned once, referenced here). Empty-after-trim and over-long names share one 400 message, `ERR-NAME-INVALID`, because one name check guards both.

Page / static routes:

| ID | Path | Behavior |
|---|---|---|
| `ROUTE-LANDING-PAGE` | `GET /` | Serve the landing page's bytes directly (no redirect to the directory URL). |
| `ROUTE-SESSION-PAGE` | `GET /session/{id}` | Serve the session page (id resolved client-side). |
| `ROUTE-STATIC-ASSETS` | `GET /vendor/*`,`/css/*`,`/js/*` | Serve static assets from the embedded file tree (from disk in the dev environment). |

WebSocket event envelope — all frames `{type, data?, cols?, rows?, name?}`; `data` is **base64** both directions; `name` is a plain JSON string. Realized by one server-side dispatcher. **Connection authorization (event-surface parity, asserted explicitly): none** — no handshake credential, no per-resource subscribe check; any client reaching the origin may attach to any session id (the trusted-network posture owned by Security, restated here as a checkable absence, not an omission). **Envelope-wide failure behavior:** undecodable JSON → frame silently dropped (REQ-EVT); server write failure → conn closed (client reconnect+replay heals). **Internal tuning, not contract:** ping 30s / pong deadline 60s.

| ID | Direction | Shape | Behavior |
|---|---|---|---|
| `EVT-WS-INPUT` | client→server | `{type:"input", data:base64}` | base64-decode (invalid → skip frame) → write to PTY; PTY write error closes conn. |
| `EVT-WS-RESIZE` | client→server | `{type:"resize", cols, rows}` | applied only if `cols>0 && rows>0` (`INV-RESIZE-POSITIVE-DIMS`). |
| `EVT-WS-OUTPUT` | server→client | `{type:"output", data:base64}` | scrollback replay on attach, then live PTY pump; dropped when the client's outbound queue is full (`ADR-0004`). |
| `EVT-WS-CLOSED` | server→client | `{type:"closed"}` | bash exited (`session done`) → notify, close conn; client shows "Session ended". |
| `EVT-WS-DISPLACED` | server→client | `{type:"displaced"}` | a new client attached → previous one told to stop reconnecting (`INV-CLIENT-SINGLETON-KICK`). |
| `EVT-WS-RENAMED` | server→client | `{type:"renamed", name:string}` | sent once to the attached client after a rename that changed the name; `name` = the new trimmed name. Not sent for a same-name rename, not replayed on attach, and not delivered to displaced or disconnected clients — those read the name from `API-LIST-SESSIONS` on (re)attach. A lost frame is healed the same way. Delivery rides its own queue, never dropped by output back-pressure (`ADR-0005`); a pending frame is discarded when its client is displaced. It may arrive before the scrollback replay on attach; order relative to `output` frames is not guaranteed. The browser client ignores server frame types it does not know, so a client without `renamed` handling keeps working. |

Library facades (browser/app-internal swappable seams):

- `LIB-TERMINAL-ADAPTER` — the terminal facade; isolates all xterm usage. Its 13 members: attach to a DOM element; write data (optional completion callback); subscribe to typed input; subscribe to size changes; resize to columns × rows; focus; dispose; scroll to bottom; toggle scroll lock (optional forced state); save and restore the viewport position; and three read-only values: whether the view is at the bottom, the viewport's top row, and the scroll-lock state. Deps: `DEP-XTERM`, `DEP-XTERM-FIT`, `DEP-XTERM-WELINKS`.
- `LIB-UTILS` — browser helpers: HTML-escaping of a string, and formatting an ISO timestamp as relative time. Relative time serves landing/session rendering; escaping enforces `INV-XSS-ESCAPE-HTML` on any markup-insertion path (session names reach the DOM as text, never markup).
- `LIB-NOTE-EDITOR` — the notes panel: initialize, switch tab, send the active tab's content to the terminal, copy it, export all tabs, delete the current tab, delete all readonly tabs, prepend text to the active editable tab. Depends on `DEP-CODEMIRROR`; realizes `ENTITY-NOTE-TAB`, `OUT-NOTES-EXPORT`, `INV-NOTE-*`. `[REVISIT]` it reaches the terminal through page-global objects rather than an injected dependency.
- `LIB-PRESET-UI` — the preset popup (pick a preset and insert its content) and the preset editor (browse, edit and save the preset store). Talks to `API-GET-PRESETS`, `API-PUT-PRESETS`, `API-USE-PRESET`.
- `LIB-SESSION-MANAGER` — server-side session registry service: create, list, look up, rename and kill sessions, and remove a session whose shell ended (see Architecture `COMPONENT-SESSION-MGR`).
- `LIB-PRESET-MANAGER` — server-side preset store service: load at startup, read, save the full store, mark a preset used (see `COMPONENT-PRESET-MGR`).

> The two server-internal service facades, `LIB-SESSION-MANAGER` and `LIB-PRESET-MANAGER`, are bound in the binding map so behavior changes surface as drift.

Emitted document:

- `OUT-NOTES-EXPORT` — client-downloaded Markdown: filename `notes-{sessionName}-{yyyymmdd-HHmm}.md` (session name via the facade getter, fallback session id; `:` stripped for filename safety); body = all tabs **oldest-first** (the stored tab order reversed) joined by `\n\n---\n\n` (empty tabs include their empty content — content verbatim, no front-matter); MIME `text/markdown`; ordering + separator are the versionable surface consumers (the operator's own saved files) may rely on. Asserted by a unit test (filename pattern, oldest-first join, MIME, URL revoke) and the E2E download checks, bound in the binding map.

## Acceptance criteria

**Contract-grade self-assessment** (bar: every element signature + typed I/O projection + optionality/empty-value + total error catalog + pre/postconditions + side-effects + owner + served CAP; event-surface parity incl. subscription authz; validators honor Domain id format; canonical single bounds; OUT-schema for emitted doc):

- HTTP elements ×9: concrete projections (`[{id,name,created_at,last_active,connected}]`, full store, partial `{recentlyUsed}`), optionality/empty-value semantics incl. the whitespace-trim rule, side-effects/idempotency, owner+CAP ✓.
- Error catalog `ERR-###` ×10 — total (app + framework rows, no leak path), each with Forced-by(tier); eight rows proven ✓ incl. the fault-injected 500-paths and the 405; `ERR-KILL-FAILED`/`ERR-MARK-USED-FAILED` carry explicit **accept** dispositions (proven sibling write path; pattern-uniform); client-half total rule fixed once in `PATTERN-ERROR`.
- Event surface ×6: projections + failure behavior + explicit authz assertion ("none — trusted network") ✓; ping/pong is an implementation note, not contract ✓.
- Id-format: UUIDv4 (Domain-owned) with lookup-based validator rationale ✓. Bounds stated once each (`INV-SESSION-NAME-MAXLEN`, `INV-MRU-CAP` — the latter with its PUT full-store-replace scope stated).
- Emitted document — `OUT-NOTES-EXPORT` field/section/order/separator contract complete; asserted (unit + E2E) ✓.
- Versioning: absent-scope (co-deployed client) — Non-goals, partition complete.
- **Residuals:** none.
