---
artifact: product-doc
role: concern
concern-id: quality-and-testing
behavior: core
trigger: always
in-scope-subaspects: [test-pyramid-test-types, coverage-map, quality-bars-gates, real-flow-e2e-standard, test-stage-fidelity-mapping, test-data-strategy]
current-rung: contract-grade
status: published
version: 0.4.0
---

# Quality & Testing — web-terminal

> Suites, coverage map, gates, and the fidelity staging of "tested". Mechanics highly code-recoverable.

## Purpose & Scope

Three automated suites — Go (unit + in-process HTTP/WS handler tests over a mock-PTY seam), vitest/jsdom (frontend module tests) and a Playwright real-flow E2E battery — gated by GitHub Actions. Covers the pyramid, the contract-coverage map, the CI quality bars, the scheduled nightly gate, the real-flow E2E standard, and the stage-fidelity map. This concern tracks test-proven state; capability `Verified` status stays with Delivery's build status.

## Non-goals / Out-of-scope

- `manual-exploratory` — **absent**: no defined manual-exploratory process; ad hoc use by the operator only.
- `specialized-testing` — **absent**: no load/fuzz/pen-test subject for a single-user LAN tool (trait fact: no regulated/multi-tenant surface).

## Requirements

- **REQ-PYRAMID** — Go: pure unit tests of the session and preset managers (temp files, mock PTY spawn) + API-handler tests that drive the real route table in-process over the mock PTY spawn seam and an in-memory static filesystem, with a real WebSocket dial for framing. Frontend: vitest + jsdom against the jsdom-safe modules (CodeMirror stubbed). Top: the E2E battery (REQ-E2E).
- **REQ-GATES** — the CI workflow runs all of: backend Go tests with the dev build tag; govulncheck; golangci-lint (gosec/revive/misspell/unconvert); frontend unit tests; frontend lint; npm audit at high severity; Trivy filesystem scan (HIGH/CRITICAL fail). CodeQL (Go + JavaScript) runs on push, pull request and weekly. The release workflow requires CI and CodeQL green before it builds the image. This suite plus CodeQL is the merge gate for a pull request into `release/*` or `maintenance/*` (Delivery `REQ-MERGE-GATE`).
- **REQ-NIGHTLY-GATE** — a scheduled gate, daily at 03:00 UTC, over every `release/*` and `maintenance/*` branch head that no earlier nightly run has covered (a head already covered is skipped). On each such head it runs the full REQ-GATES suite and CodeQL, builds the image, and runs the whole E2E battery (desktop and phone projects) against it at release fidelity (REQ-E2E). It can be started by hand to re-run a branch after a fix to a red run, never merely because a merge happened. A red run opens a bug issue naming the branch, the head commit and the failing checks; if an open nightly bug for that branch exists, the run comments there instead. No automatic retries (REQ-FLAKE).
- **REQ-COVERAGE-MAP** — every in-scope Contract-grade+ contract owes an observable check; current state in Contracts.
- **REQ-E2E** — realizes `E2E-STANDARD`. **Playwright** (headless Chromium): 40 specs, run in a desktop project and a phone project (390×844, touch) against the **compose-built image at release fidelity** — real PTY, real browser navigation, **no own-code bypass or substitution** (there are no external services to fake; the substituted externals of merge-tier tests do not exist at this tier). The battery **drives every interactive control on both `SCREEN-###` at least once, including default/empty states** (enumeration under Contracts), asserting non-error rendered outcomes. Real-flow proof of `CAP-SESSION-MGMT` / `CAP-PRESET-MGMT` / `CAP-NOTES` and the **sole proof run of `SUCCESS-USAGE-DAILY`** (test-only, Product `REQ-SUCCESS-MODEL`). The phone project covers `JOURNEY-MOBILE-ATTACH` (Product `REQ-MOBILE-JOURNEY`); `JOURNEY-RENAME` (UX) runs in both projects. The battery runs against a stack started for it alone and never against the demo (`ENV-DEMO`), because its specs delete every session and replace the preset store: Playwright takes the server's base URL from `E2E_BASE_URL` and refuses to start without it (the nightly gate's own runner stack; locally a throwaway container on a free port). Two test-inspection hooks on the session page expose the terminal buffer and socket; no behavior branches on them.
- **REQ-FIDELITY** — merge-gate fidelity map: own code always real (`chi` routes, session/preset managers, WS handler are the real units); **substituted externals**: the PTY (host dependency) via the mock PTY spawn seam; filesystem via an in-memory filesystem or temp dirs for unit tests (API tests use real temp files for presets). Browser DOM substituted by jsdom. Platform host: linux CI runners. E2E tier: nothing substituted at all.
- **REQ-TEST-DATA** — presets: temp files per test; sessions: mock-spawned `cat`-style processes; notes: in-memory localStorage shim. No committed fixtures used as live state — the dev seed-store concern is a `[REVISIT]` in Domain & Data.
- **REQ-FLAKE** — flake/re-run policy (owner decision): **zero automatic retries, no quarantine list**. Red ⇒ investigate; a confirmed genuine transient ⇒ **record the incident + both run log lines** and proceed re-run-green; functional tiers only (measurement tier: `n/a` — no perf targets in scope).
- **REQ-LOCAL-GATE** — local `make test` mirrors the CI test gate exactly (same suites, same dev build tag), so the local default gate equals the CI gate and is green from a clean clone.

## Open Questions

- None open.

## Dependencies & Cross-references

- Coverage targets are the `INV-*` register (Domain), `API-*`/`EVT-*` (Interfaces), `OUT-NOTES-EXPORT` (Interfaces), `SCREEN-*` (UX).
- Gates feed Delivery Process: `REQ-MERGE-GATE` consumes REQ-GATES; `REQ-NIGHTLY` consumes REQ-NIGHTLY-GATE; the release gate and build status consume REQ-E2E.

## Examples / Worked scenarios

*Displacement test as pattern:* the WS displacement integration test (bound under `INV-CLIENT-SINGLETON-KICK`) registers two WS clients on one session through the real route table and asserts the first receives `displaced` — a contract test where the only substituted external is the PTY. The real-flow counterpart (two browsers, one real PTY) is an E2E spec bound under `EVT-WS-DISPLACED`.

## Design Decisions

| Decision | Rationale |
|---|---|
| Mock-PTY spawn seam instead of real PTYs in tests | PTY spawning is the one hostile host dependency; seam keeps CI hermetic while all own logic stays real. |
| Security-tooling layer (govulncheck + Trivy + audit + CodeQL) over pen-testing | Compensates the no-auth design at zero runtime cost; fits trusted-network policy without pretending to certify it. |

## Contracts

Coverage map (check → contracts → proof; `✓` = asserted today, `—` = owed). Every proof is located through the binding map's `asserted_by` entries for the listed contracts; the kind says which tier proves it.

| Check | Contracts | Proof |
|---|---|---|
| Session create/list/kill API, name rules, auto-removal on exit | `API-CREATE-SESSION`, `API-LIST-SESSIONS`, `API-KILL-SESSION`, `INV-SESSION-NAME-UNIQUE`, `INV-SESSION-NAME-REQUIRED`, `INV-SESSION-AUTOCLEAN-ON-EXIT`, `LIB-SESSION-MANAGER` | binding map (asserted_by) — unit + integration ✓ |
| Scrollback capped at 1 MiB | `INV-SCROLLBACK-CAP-1MB` | binding map (asserted_by) — unit ✓ |
| One client per session, ownership-guarded detach, socket needs a live session; echo / replay / closed / displaced round trips | `INV-CLIENT-SINGLETON-KICK`, `INV-CLEARCLIENT-OWNERSHIP`, `INV-WS-SESSION-MUST-EXIST`, `API-WS-SESSION`, `EVT-WS-INPUT`, `EVT-WS-OUTPUT`, `EVT-WS-CLOSED`, `EVT-WS-DISPLACED` | binding map (asserted_by) — unit + integration (real framing); closed and displaced also e2e, desktop ✓ |
| Preset store, MRU rules, presets API | `INV-MRU-*`, `INV-PRESETS-*`, `API-GET-PRESETS`, `API-PUT-PRESETS`, `API-USE-PRESET`, `LIB-PRESET-MANAGER` | binding map (asserted_by) — unit + integration ✓ |
| HTML escaping, relative-time formatting | `INV-XSS-ESCAPE-HTML`, `LIB-UTILS` | binding map (asserted_by) — unit ✓ |
| Terminal adapter behavior | `LIB-TERMINAL-ADAPTER` | binding map (asserted_by) — unit ✓ |
| Note editor rules | `INV-NOTE-*`, `LIB-NOTE-EDITOR` | binding map (asserted_by) — unit ✓ |
| Resize frames need positive dimensions | `INV-RESIZE-POSITIVE-DIMS`, `EVT-WS-RESIZE` | binding map (asserted_by) — unit + integration ✓ |
| Split clamp and reconnect policy | `INV-SPLIT-CLAMP`, `INV-WS-RECONNECT-POLICY` | binding map (asserted_by) — unit (single-source constants) + e2e, desktop (drag-past-edge clamp; socket drop → reconnect) ✓ |
| Session-name length bound, counted in code points | `INV-SESSION-NAME-MAXLEN` | binding map (asserted_by) — server guard: unit + integration ✓; client check: unit ✓ |
| Whitespace trimmed, empty-after-trim rejected | `INV-SESSION-NAME-TRIM` | binding map (asserted_by) — integration + unit (server guard and client check) ✓ |
| Preset save survives a crash (failed save preserves the original; no temp residue) | `INV-PRESETS-ATOMIC-WRITE` | binding map (asserted_by) — unit ✓ |
| Preset file written with mode 0600 | `SEC-STORE-PERM` | binding map (asserted_by) — unit ✓ |
| Preset popup/editor; notes export shape | `LIB-PRESET-UI`, `OUT-NOTES-EXPORT` | binding map (asserted_by) — unit + e2e, desktop (filename/download) ✓ |
| Modal focus trap (Tab cycles inside, Esc closes and restores focus) | UX `REQ-MODAL-CONTRACT`, bound under `SCREEN-LANDING` | binding map (asserted_by) — unit + e2e, desktop (tab cycle, Esc restore) ✓ |
| Session rename API: 200 / 400 body / 400 name incl. whitespace-only and > 64 code points / 404 / 409 / same-name no-op; uniqueness on rename incl. two concurrent renames to one name (exactly one wins); code-point count on rename (64 multi-byte characters accepted, 65 rejected); rename preserves the session | `API-RENAME-SESSION`, `INV-SESSION-NAME-UNIQUE`, `INV-SESSION-NAME-MAXLEN`, `INV-SESSION-RENAME-PRESERVES` | binding map (asserted_by) — unit + integration ✓ (concurrency test also run under `-race`) |
| `renamed` frame: sent to the attached client on a changing rename; not sent on a same-name rename; not sent to a displaced client; a frame arriving before the scrollback replay is applied and does not disturb the replay; queue keeps the newest, is discarded on displacement, is unaffected by a full output queue; client retitles without reload and an open field keeps its text | `EVT-WS-RENAMED` | binding map (asserted_by) — integration (real framing) + unit (queue) + e2e, desktop (client handling) ✓ |
| Rename control: save on Enter/blur, Escape cancel, unchanged-name no request, error copy per status incl. unpredicted 400 and network failure, blur after an error re-saves only changed text, external name while open, refresh keeps an open edit, a vanished row goes while editing, `renamed` retitles the page, name re-read on re-attach, the status bar grows to a second line and the terminal re-fits, a notes export after a rename uses the new name, pencil hidden while editing and available while displaced or the socket is down, status refresh applies the name, 404 on the session page → session-ended with no reconnect, Kill still works, focus returns to the pencil only after Enter/Escape, name rendered as text; accessible name "Rename session", error text described-by the field | `CONTROL-RENAME`, `A11Y-RENAME` | through the `SCREEN-LANDING` and `SCREEN-SESSION` bindings — unit (shared control) + e2e, desktop (each page) ✓ |
| Real-flow battery and journeys | `JOURNEY-MOBILE-ATTACH`, `JOURNEY-RENAME`, `SCREEN-LANDING`, `SCREEN-SESSION` | binding map (asserted_by, under `SCREEN-*`) — e2e, desktop + phone: 40 Playwright specs green against the compose-built image ✓ |

Quality bars (CI gates): backend tests+govulncheck · lint-go · frontend tests+lint+npm-audit(high) · Trivy fs (HIGH/CRITICAL fails) · CodeQL · release blocked on ci+codeql · nightly gate (REQ-NIGHTLY-GATE). Flake policy: REQ-FLAKE (zero retries, no quarantine).

`E2E-STANDARD` control battery (both in-scope screens; every control driven ≥1× incl. default/empty state):

- `SCREEN-LANDING`: name field submit **empty** (expect inline error, no session), submit valid, submit duplicate name (expect "already exists" copy), enter via keyboard (Enter), open a listed session, kill from list, list refresh reflects server state (create elsewhere → appears ≤5 s); **rename** from a row: valid (row shows new name), empty ("Name is required", no request), duplicate ("Name already in use", edit stays open), Escape (name restored), blur saves, an open edit survives a list refresh.
- `SCREEN-SESSION`: type + `Enter` (expect echoed output in xterm buffer), Ctrl-C (expect shell prompt), scroll-lock toggle both ways + viewport button states, splitter drag (pointer: expect clamp respected), notes: create tab state default, type, **send** (readonly flip + terminal received text), copy, **export** (download event + filename pattern, per `OUT-NOTES-EXPORT`), delete readonly + cancel-path of confirm modal, tab switching; status-bar **rename** (tab title + status bar show the new name); a rename from the landing page while this session is open retitles it without reload; a rename while this tab is disconnected shows after it reconnects; session controls: a kill from elsewhere → "Session ended" overlay, status-bar Kill → the session is gone from the list, second-browser attach → first sees displaced/stopped state; disconnect LAN (server down mid-session) → reconnect ladder visible.
- Tier rule: real PTY & real server; assertions on **rendered outcomes** (DOM/xterm buffer), never on internal state; run against the compose-built image before a pull request opens (new and changed specs, Delivery `REQ-MERGE-GATE`) and in full by the nightly gate (REQ-NIGHTLY-GATE).

Event-surface disposition (delivery/authz/fan-out parity): delivery ✓ (WS round-trip tests, real framing); **authz — `n/a` row:** no auth exists to check (asserted absence, Interfaces §event-surface — handshakes-exist checks cover the only gate); fan-out ✓ (kick/displacement two-client tests). `SUCCESS-USAGE-DAILY` — **test-only** (Product `REQ-SUCCESS-MODEL`): its proof *is* a green battery run — one run, all per-`CAP` `SUCCESS-*` rows; no separate usage-signal row exists or is owed ✓. `ROUTE-*` — page-route assertions for `/healthz` and the landing and session-page routes (binding map — integration) ✓; static-content delivery otherwise `n/a` (bytes-from-FS facts). Input-edge inputs (interfaces elements): rename edges (empty, whitespace-only, null/missing, > 64 code points, unknown id, taken name, same name) ✓; name empty→400 ✓, malformed JSON→400 ✓, unknown path-ids→404 ✓; whitespace name: trim + reject empty-after-trim (`INV-SESSION-NAME-TRIM`, Domain) with the MAXLEN-guard regression tests ✓.

## Acceptance criteria

**Contract-grade self-assessment** (bar: coverage map over every in-scope contract ID incl. edges/`n/a` rows + `E2E-STANDARD` specifying control operation + quality bars incl. flake policy + test-data strategy):

- Pyramid + test data + fidelity map: specified above ✓ (substitution list explicit; "no externals at E2E tier" stated, not omitted).
- Coverage map: check rows above + the binding map's locator-level `asserted_by` entries; parity dispositions for events ✓, `SUCCESS`/`ROUTE` given explicit `n/a` (no silent omissions) ✓; input-edge dispositions per element ✓ (all edges tested, including the rename API's).
- `E2E-STANDARD`: tool (Playwright), fidelity (release artifact, nothing substituted), per-screen control battery incl. empty/default states, outcome rule (rendered, determinism-friendly) ✓.
- Quality bars: CI gate list ✓ + nightly gate (REQ-NIGHTLY-GATE) ✓ + flake/re-run policy (zero retries/no quarantine; recording rule) ✓.
- **Residuals:** none owed. Capability `Verified` status follows its owning rule in Delivery (build status; per-release smoke results in the tag's release notes), not any test debt.
