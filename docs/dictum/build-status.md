# Build-Status Record — web-terminal

The Verified-rung / implementation-status record owned by Delivery Process (`delivery-process.md` → `build-status`). Separate from the manifest: doc maturity ≠ implementation status.

**Baseline note** — seeded by `doc-excavate` at `c544a3c`. Reverse-authoring **never asserts `Verified`**: the green suites (38 Go + 39 vitest, all passing at excavation) are **candidate** evidence for Delivery to adjudicate, never a rung claim from the docs side.

## Slices

| # | Slice | Type | Realizes | Built | Verified (stage) | Proof |
|---|-------|------|----------|:---:|---|---|
| 1 | Session management (create/list/kill/attach/replay/kick) | full | `CAP-SESSION-MGMT` | ✅ | — (candidate: merge-fidelity tests + real-flow E2E green; `Verified` = next-release manual smoke) | `TestWS*` / `TestCreate*` (`bindings.yaml`) + `frontend/e2e/desktop/session.spec.js` (PTY echo, reconnect, displacement, kill) |
| 2 | Preset store (CRUD/MRU/atomic file) | full | `CAP-PRESET-MGMT` | ✅ | — (candidate: merge-fidelity tests green; atomic-write crash proof + 0600 mode test landed) | `TestMarkUsed*`, `TestPutPresets*`, `atomic_internal_test.go`, `perm_test.go` + e2e preset popup insert/editor |
| 3 | Notes (client-only editor/persist/export/send) | full | `CAP-NOTES` | ✅ | — (candidate: jsdom unit + real-flow green) | `notes.test.js`, `notes-export.test.js` (`OUT-NOTES-EXPORT` shape asserted) + e2e send/export |
| 4 | App hosting (static pages/assets, dev+prod) | headless | `CAP-APP-HOSTING` | ✅ | — | `routes_test.go` route assertions + e2e page loads against compose artifact |

- **Built** ✅ — code exists (as-built baseline + slice-plan rows 1–7 landed this pass).
- **Verified** — none claimed; the E2E precondition (`frontend/e2e/`, 20 specs green vs the compose artifact) is satisfied for slices 1–3; Delivery adjudicates the remaining manual release-smoke rung (release gate is ratified-manual — Delivery `REQ-RELEASE-GATE`).

## Gate status (summary)

- **Merge gate (`ENV-DEV`):** CI green; locally identical by construction (Quality `REQ-LOCAL-GATE` **landed**: `make test` runs `go test -tags dev ./...` + `npm test`). Current local counts: backend all packages green; frontend unit 63/63; E2E 20/20 vs compose (`make test-e2e`); lint clean.
- **Release gate (`ENV-PROD`):** **ratified-manual** (Delivery `REQ-RELEASE-GATE`) — the runbook *is* the contract, permanent by owner decision; real-infra PTY + volume checks are run every release, never silently skipped. Passing runs are recorded in the release ledger below from the next tag onward (`REQ-RELEASE-ROLE`).

## Release ledger

Per-release real-PTY smoke passes (`REQ-RELEASE-GATE`), newest first. Tags `v0.0.1`–`v0.0.6` predate the ledger — **permanently uncertified** (settled: never claimed, nothing to backfill; the ledger starts at the next tag).

| Tag | Date | Smoke (PTY session/preset/note) | Runner |
|---|---|---|---|
| — | — | ledger live from next release | owner |
- **Blocked-by-environment:** none currently recorded.

## Capability coverage

All four in-scope `CAP-*` are **built** (rows above), none yet **Verified**. All four — incl. `CAP-APP-HOSTING` — carry candidate proofs (route tests + e2e page loads). No CAP is built in a single layer.

## Defects that revoke/qualify status

- `INV-SESSION-NAME-MAXLEN-64` / `INV-SESSION-NAME-TRIM` — former defects (backend enforcement + trim/reject owed); **both fixed and regression-tested this pass** (`backend/api/sessions.go`, `TestCreateSessionNameMaxLen`/`WhitespaceName`/`NameTrimmed`). No defects currently qualify slice status.
