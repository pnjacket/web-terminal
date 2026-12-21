---
artifact: product-doc
role: concern
concern-id: quality-and-testing
behavior: core
trigger: always
in-scope-subaspects: [test-pyramid-test-types, coverage-map, quality-bars-gates, real-flow-e2e-standard, test-stage-fidelity-mapping, test-data-strategy]
current-rung: contract-grade
status: published
version: 0.3.0
---

# Quality & Testing — web-terminal

> Suites, coverage map, gates, and the fidelity staging of "tested". Mechanics highly code-recoverable; reverse-authored from `c544a3c` (all suites executed read-only at excavation and green).

## Purpose & Scope

Two automated suites — Go (unit + in-process HTTP/WS handler tests over a mock-PTY seam) and vitest/jsdom (frontend module tests) — gated by GitHub Actions. Covers the pyramid, the contract-coverage map, the CI quality bars, the real-flow E2E standard (**landed** this pass), and the stage-fidelity map. This concern tracks build/proven verification state (the `Verified` rung stays with Delivery).

## Non-goals / Out-of-scope

- `manual-exploratory` — **absent**: no defined manual-exploratory process; ad hoc use by the operator only.
- `specialized-testing` — **absent**: no load/fuzz/pen-test subject for a single-user LAN tool (trait fact: no regulated/multi-tenant surface).

## Requirements

- **REQ-PYRAMID** — Go: pure unit (`session`, `preset` packages over temp files and mock spawn) + API-handler tests (`api` package, httptest + `newTestServer` with `MockSpawnFn` + `fstest.MapFS` statics; `dialWS` for real WS framing over mock PTY). Frontend: vitest + jsdom against jsdom-safe modules (`utils`, `terminal`, `notes` — CodeMirror mocked).
- **REQ-GATES** (CI, `.github/workflows/ci.yml`) — all of: backend `go test -tags dev ./...`; `govulncheck`; golangci-lint (gosec/revive/misspell/unconvert); frontend `npm test`; `npm run lint`; `npm audit --audit-level=high`; Trivy fs scan (HIGH/CRITICAL exit-1). CodeQL (go+js) on push/PR/weekly. Release job requires ci+codeql green.
- **REQ-COVERAGE-MAP** — every in-scope Contract-grade+ contract owes an observable check; current state in Contracts.
- **REQ-E2E — realizes `E2E-STANDARD` (specified earlier; **implemented this pass**, slice row 7).** Standard: **Playwright** (devDependency; headless chromium), run against the **compose-built image at release fidelity** — real PTY, real browser navigation, **no own-code bypass or substitution** (there are no external services to fake; the substituted externals of merge-tier tests do not exist at this tier). The battery **drives every interactive control on both `SCREEN-###` at least once, including default/empty states** (enumeration under Contracts), asserting non-error rendered outcomes. Real-flow proof of `CAP-SESSION-MGMT` / `CAP-PRESET-MGMT` / `CAP-NOTES` and the **sole proof run of `SUCCESS-USAGE-DAILY`** (redefined test-only, Product `REQ-SUCCESS-MODEL`). A mobile-viewport project row covers `JOURNEY-MOBILE-ATTACH` (Product `REQ-MOBILE-JOURNEY`); `JOURNEY-RENAME` (UX) owes a desktop row and a phone-viewport row. **Landed:** `frontend/playwright.config.js` + `frontend/e2e/` — 20 specs (10 landing, 9 session, 1 mobile journey) green against the compose stack (`make test-e2e` or `npm run test:e2e`, requires the stack up); two test-inspection hooks (`window.__xterm`, `window.__ws`) exist solely to observe buffer/socket state — no behavior branches on them.
- **REQ-FIDELITY** — merge-gate fidelity map: own code always real (`chi` routes, session/preset managers, WS handler are the real units); **substituted externals**: the PTY (host dependency) via `MockSpawnFn`; filesystem via `fstest.MapFS`/temp dirs for unit tests (API tests use real temp files for presets). Browser DOM substituted by jsdom. Platform host: linux CI runners. E2E tier: nothing substituted at all.
- **REQ-TEST-DATA** — presets: temp files per test; sessions: mock-spawned `cat`-style processes; notes: in-memory localStorage shim. No committed fixtures used as live state — dev seed-file smell tracked as `[REVISIT]` S-17 in Domain & Data.
- **REQ-FLAKE** — flake/re-run policy (owner-confirmed): **zero automatic retries, no quarantine list**. Red ⇒ investigate; a confirmed genuine transient ⇒ **record the incident + both run log lines** and proceed re-run-green; functional tiers only (measurement tier: `n/a` — no perf targets in scope).
- **REQ-OVED-ORDER** — owner-ordered fill sequence for owed rows (this pass): **(1)** cheap guards: `INV-RESIZE-POSITIVE-DIMS`, `INV-SPLIT-CLAMP`, `INV-WS-RECONNECT-POLICY`, plus the `INV-SESSION-NAME-MAXLEN` backend guard + regression (defect fix), `INV-SESSION-NAME-TRIM` (whitespace-only rejected — decided, was an untested edge), and the Performance budget-constant guards (`maxScrollback`/`outChan`/reconnect bounds); **(2)** `presets.js`/`session.js` unit coverage (none today) + `OUT-NOTES-EXPORT` shape assertion + 405/error-row integrations + **modal keyboard-inertness fix slice** (UX `REQ-MODAL-CONTRACT` defect) + visible landing fetch-error (with `PATTERN-ERROR` read-failure fix) + `SEC-STORE-PERM` 0600 mode-bit unit assertion (Security); **(3)** `E2E-STANDARD` Playwright battery **last** (incl. mobile-viewport row). Build-hygiene slices independent of tests may interleave anywhere: vendor checksums + CM version pinning (Integrations `REQ-VENDOR-INTEGRITY`), Makefile `-tags dev` mirror (`REQ-LOCAL-GATE`). (Sequenced concretely into the dependency-ordered backlog by Delivery `REQ-SLICE-PLAN` rows 1–7; no CAP may claim Verified before its E2E row is green. **Status: rows 1–7 all landed this pass — steps (1), (2), (3) complete.**)
- **REQ-LOCAL-GATE** — S-12 adjudicated: **`make test` must mirror CI exactly — add `-tags dev`** (one-line fix; local default gate = CI gate; green from clean clone). **Landed** (`Makefile: test-backend` runs `go -C backend test -tags dev ./...`); closes the long-standing `[REVISIT]` as a decision.

## Open Questions

- None open. S-12 → decided (REQ-LOCAL-GATE, **fix landed this pass**); owed-test priority → decided (REQ-OVED-ORDER, **all steps landed this pass**). No markers remain in this concern.

## Dependencies & Cross-references

- Coverage targets are the `INV-*` register (Domain), `API-*`/`EVT-*` (Interfaces), `OUT-NOTES-EXPORT` (Interfaces), `SCREEN-*` (UX).
- Gate items and deferral rules: Delivery Process (release gate, build-status record).

## Examples / Worked scenarios

*Displacement test as pattern:* `TestWSClientDisplacement` registers two WS clients on one session through the real route table and asserts the first receives `displaced` — a contract test where the only substituted external is the PTY. A comparable real-flow test (two browsers, one real PTY) does not exist.

## Design Decisions

| Decision | Rationale |
|---|---|
| Mock-PTY seam (`NewManagerWithSpawnFn`) instead of real PTYs in tests | PTY spawning is the one hostile host dependency; seam keeps CI hermetic while all own logic stays real. |
| Security-tooling layer (govulncheck + Trivy + audit + CodeQL) over pen-testing | Compensates the no-auth design at zero runtime cost; fits trusted-network policy without pretending to certify it. |

## Contracts

Coverage map (contract → checking suite; `✓` = asserted today, `—` = owed; the full locator-level map is `bindings.yaml`):

| Area | Checked today by |
|---|---|
| `INV-SESSION-NAME-UNIQUE`, `INV-SESSION-NAME-REQUIRED`, `INV-SESSION-AUTOCLEAN-ON-EXIT`, session CRUD API | `backend/session/manager_test.go`, `backend/api/sessions_test.go` (18 tests) ✓ |
| `INV-SCROLLBACK-CAP-1MB` | `backend/session/scrollback_test.go` (5) ✓ |
| `INV-CLIENT-SINGLETON-KICK`, `INV-CLEARCLIENT-OWNERSHIP`, `INV-WS-SESSION-MUST-EXIST`; WS echo/replay/closed/displaced round-trips | `backend/session/model_test.go`, `backend/api/ws_test.go` (10) ✓ |
| `INV-MRU-*`, `INV-PRESETS-*`, presets API | `backend/preset/manager_test.go`, `backend/api/presets_test.go` (14) ✓ |
| `INV-XSS-ESCAPE-HTML` | `frontend/js/test/utils.test.js` (12) ✓ |
| terminal adapter behavior | `frontend/js/test/terminal.test.js` (7) ✓ |
| `INV-NOTE-*` | `frontend/js/test/notes.test.js` (20) ✓ |
| `INV-RESIZE-POSITIVE-DIMS` | `backend/api/guard_internal_test.go` + `TestResize*` ✓ |
| `INV-SPLIT-CLAMP`, `INV-WS-RECONNECT-POLICY` | `frontend/js/policy.js` single-source constants asserted by `frontend/js/test/policy.test.js`; behavior proven in `frontend/e2e/desktop/session.spec.js` (drag-past-edge clamp; socket-drop → reconnect) ✓ |
| `INV-SESSION-NAME-MAXLEN` | backend guard `maxSessionNameLen` (`backend/api/sessions.go`) + `TestCreateSessionNameMaxLen`, `TestCreateSessionNameMaxLenCodePoints`, `TestValidSessionName` ✓; client check `checkSessionName` in `policy.test.js` ✓ |
| `INV-SESSION-NAME-TRIM` | trim+reject in handler + `TestCreateSessionWhitespaceName`/`TestCreateSessionNameTrimmed` ✓ |
| `INV-PRESETS-ATOMIC-WRITE` (crash) | `backend/preset/atomic_internal_test.go` (failed save preserves original; no temp residue) ✓ |
| `SEC-STORE-PERM` (0600) | `backend/preset/perm_test.go` ✓ |
| `LIB-PRESET-UI`, `OUT-NOTES-EXPORT` | `frontend/js/test/presets.test.js`, `frontend/js/test/notes-export.test.js` (+ e2e filename/download assertions) ✓ |
| Modal focus-trap (`REQ-MODAL-CONTRACT`) | `frontend/js/test/trap-focus.test.js` + e2e tab-cycle/Esc-restore specs ✓ |
| `API-RENAME-SESSION` (200 / 400 body / 400 name incl. whitespace-only and > 64 code points / 404 / 409 / same-name no-op), `INV-SESSION-NAME-UNIQUE` on rename incl. two concurrent renames to one name (exactly one wins), `INV-SESSION-NAME-MAXLEN` code-point count on rename (64 multi-byte characters accepted, 65 rejected), `INV-SESSION-RENAME-PRESERVES` | `backend/session/rename_test.go`, `backend/api/rename_test.go` ✓ (concurrency test also run under `-race`) |
| `EVT-WS-RENAMED` (sent to the attached client on a changing rename; not sent on same-name rename; not sent to a displaced client; a frame arriving before the scrollback replay is applied and does not disturb the replay) | `backend/api/ws_rename_test.go` (real framing), `backend/session/control_test.go` (queue: newest wins, discarded on displacement, unaffected by a full output queue) ✓; client handling: `frontend/e2e/desktop/session-rename.spec.js` (retitle without reload; an open field keeps its text) ✓ |
| `CONTROL-RENAME` behavior (save on Enter/blur, Escape cancel, unchanged-name no request, error copy per status, refresh keeps an open edit, `renamed` retitles the page, blur after an error re-saves only changed text, the status bar grows to a second line while editing, a notes export after a rename uses the new name, pencil hidden while editing and available while the socket is down, unpredicted 400 → retry copy, status refresh applies the name, 404 on the session page → session-ended, terminal re-fits when the bar grows/shrinks, focus returns to the pencil only after Enter/Escape); `A11Y-RENAME` (button's accessible name "Rename session", error text described-by the field, focus back on the pencil after save/cancel) | shared control: `frontend/js/test/rename.test.js` (save on Enter/blur, Escape cancel, unchanged-name no request, error copy per status incl. unpredicted 400 and network failure, blur after an error, external name while open, pencil hidden while editing, focus return, accessible name, described-by, name rendered as text) ✓; landing: `frontend/e2e/desktop/landing-rename.spec.js` (Enter/blur save, Escape, duplicate, empty, 404, refresh keeps an open edit while other rows update, a vanished row goes while editing) ✓; session page: `frontend/e2e/desktop/session-rename.spec.js` (Enter save retitles, `renamed` retitle, name re-read on re-attach, bar growth + terminal re-fit, 404 → session-ended with no reconnect, pencil while displaced, notes export uses the new name, Kill still works) ✓ |
| Real-flow E2E (REQ-E2E) | `frontend/e2e/` — 20 Playwright specs (desktop + mobile projects) green vs compose stack ✓ |

Quality bars (CI gates as built): backend tests+govulncheck · lint-go · frontend tests+lint+npm-audit(high) · Trivy fs (HIGH/CRITICAL fails) · CodeQL · release blocked on ci+codeql. Flake policy: REQ-FLAKE (zero retries, no quarantine).

`E2E-STANDARD` control battery (both in-scope screens; every control driven ≥1× incl. default/empty state):

- `SCREEN-LANDING`: name field submit **empty** (expect inline error, no session), submit valid, submit duplicate name (expect "already exists" copy), enter via keyboard (Enter), open a listed session, kill from list, list refresh reflects server state (create elsewhere → appears ≤5 s); **rename** from a row: valid (row shows new name), empty ("Name is required", no request), duplicate ("Name already in use", edit stays open), Escape (name restored), blur saves, an open edit survives a list refresh.
- `SCREEN-SESSION`: type + `Enter` (expect echoed output in xterm buffer), Ctrl-C (expect shell prompt), scroll-lock toggle both ways + viewport button states, splitter drag (pointer: expect clamp respected), notes: create tab state default, type, **send** (readonly flip + terminal received text), copy, **export** (download event + filename pattern, per `OUT-NOTES-EXPORT`), delete readonly + cancel-path of confirm modal, tab switching; status-bar **rename** (tab title + status bar show the new name); a rename from the landing page while this session is open retitles it without reload; a rename while this tab is disconnected shows after it reconnects; session controls: kill → "Session ended", second-browser attach → first sees displaced/stopped state; disconnect LAN (server down mid-session) → reconnect ladder visible.
- Tier rule: real PTY & real server; assertions on **rendered outcomes** (DOM/xterm buffer), never on internal state; run at release gate (`ENV-PROD` artifact), optional nightly lane on build.

Event-surface disposition (delivery/authz/fan-out parity): delivery ✓ (WS round-trip tests, real framing); **authz — `n/a` row:** no auth exists to check (asserted absence, Interfaces §event-surface — handshakes-exist checks cover the only gate); fan-out ✓ (kick/displacement two-client tests). `SUCCESS-USAGE-DAILY` — now **test-only** (Product `REQ-SUCCESS-MODEL`): its proof *is* a green battery run — one run, all per-`CAP` `SUCCESS-*` rows; no separate usage-signal row exists or is owed ✓. `ROUTE-*` — page-route assertions **landed** (`backend/api/routes_test.go`: `/healthz`, landing + session-page routes; static-content delivery otherwise `n/a` (bytes-from-FS facts). Input-edge inputs (interfaces elements): rename edges (empty, whitespace-only, null/missing, > 64 code points, unknown id, taken name, same name) ✓; name empty→400 ✓, malformed JSON→400 ✓, unknown path-ids→404 ✓; **whitespace-name → landed**: trim + reject empty-after-trim (`INV-SESSION-NAME-TRIM`, Domain) with the MAXLEN-guard regression tests ✓.

## Acceptance criteria

**Contract-grade self-assessment** (bar: coverage map over every in-scope contract ID incl. edges/`n/a` rows + `E2E-STANDARD` specifying control operation + quality bars incl. flake policy + test-data strategy):

- Pyramid + test data + fidelity map: specified above ✓ (substitution list explicit; "no externals at E2E tier" stated, not omitted).
- Coverage map: area rows above + locator-level `bindings.yaml`; parity dispositions for events ✓, `SUCCESS`/`ROUTE` given explicit `n/a` (no silent omissions) ✓; input-edge dispositions per element ✓ (all edges tested, including the rename API's).
- `E2E-STANDARD`: tool (Playwright), fidelity (release artifact, nothing substituted), per-screen control battery incl. empty/default states, outcome rule (rendered, determinism-friendly) ✓.
- Quality bars: CI gate list ✓ + flake/re-run policy (zero retries/no quarantine; recording rule) ✓.
- **Residuals:** the `JOURNEY-RENAME` E2E (desktop + phone) is owed; otherwise **none owed** — REQ-OVED-ORDER steps (1)→(3), the REQ-LOCAL-GATE one-liner, the error-catalog proofs (500 fault-injection + 405, `backend/api/errors_test.go`), and the E2E battery all **landed this pass**. `Verified` stays withheld per its owning rule (Delivery/`build-status.md`: reproduced deploy at the next release, manual smoke), not because of any test debt.
