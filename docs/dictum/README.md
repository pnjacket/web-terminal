<!-- DERIVED FROM manifest.yaml — regenerate whenever the manifest changes (the doc-maturity-auditor flags README↔manifest drift). The manifest is authoritative. -->

# web-terminal — Doc Set Index

**Dictum doc set** · standard `v1.2.0` · packaging: per-concern · granularity: `fine`
**Provenance:** reverse-authored from code at `c544a3c` (`doc-excavate`, Part 10f), then brought to contract-grade and **reconciled with the built slices**: all originally-excavated `[ASSUMPTION]`s were owner-adjudicated and cleared; every `[GAP]` owed by the slice plan (`REQ-SLICE-PLAN` rows 1–7) has **landed** — the only permanent markers left are deliberate `[FUTURE-SCOPE]`s (backups cadence, detection-pass corpus tool, security exposure-widening re-entry) and `[REVISIT]`s.

> Product: self-hosted browser terminal for a single developer-operator — shell sessions on the host plus per-session notes and shared command presets. Runs as one Go binary in a container on the operator's own server(s), trusted network, no in-app authN/authZ (by design). Sole decision-maker = operator.

## Traits

`interface_kinds: http · events · ui` · `interactive_ui` · `deployed_service` · `persists_data (file+localStorage)` · `third_party_deps (lib/vendor)` · `perf caps` · `security_risk: network` · `code_authorship: model-authored` · `commercial: no` · `regulated: no` · `multi_locale: no`

## Concerns & rungs (derived from manifest)

Maturity ladder: `absent → sketch → specified → contract-grade │ verified`. `target` is `contract-grade` for all in-scope concerns. This is doc maturity — **`verified` ≠ built** (build status lives in [`build-status.md`](./build-status.md)).

| Concern | Behavior | Rung | Target | Doc |
|---|---|---|---|---|
| Product & Requirements | core | **contract-grade** | contract-grade | [product-and-requirements.md](./product-and-requirements.md) |
| Domain & Data | core | **contract-grade** | contract-grade | [domain-and-data.md](./domain-and-data.md) |
| Architecture | core | **contract-grade** | contract-grade | [architecture.md](./architecture.md) |
| Interfaces & Contracts | core | **contract-grade** | contract-grade | [interfaces-and-contracts.md](./interfaces-and-contracts.md) |
| Quality & Testing | core | **contract-grade** | contract-grade | [quality-and-testing.md](./quality-and-testing.md) |
| Delivery Process | core | **contract-grade** | contract-grade | [delivery-process.md](./delivery-process.md) |
| Security & Privacy | baseline | **contract-grade** | contract-grade | [security-and-privacy.md](./security-and-privacy.md) |
| Governance & Compliance | baseline | **contract-grade** | contract-grade | [governance-and-compliance.md](./governance-and-compliance.md) |
| User Experience | module (ui) | **contract-grade** | contract-grade | [user-experience.md](./user-experience.md) |
| Operations & Infrastructure | module (deployed) | **contract-grade** | contract-grade | [operations-and-infrastructure.md](./operations-and-infrastructure.md) |
| Observability & Monitoring | module (deployed) | **contract-grade** | contract-grade | [observability-and-monitoring.md](./observability-and-monitoring.md) |
| Integrations & External Deps | module (deps) | **contract-grade** | contract-grade | [integrations-and-external-dependencies.md](./integrations-and-external-dependencies.md) |
| Performance & Scalability | module (perf) | **contract-grade** | contract-grade | [performance-and-scalability.md](./performance-and-scalability.md) |
| Accessibility & i18n | module (ui) | **contract-grade** | contract-grade | [accessibility-and-internationalization.md](./accessibility-and-internationalization.md) |
| Business & Legal | module | **out of scope** (`commercial: false`) | — | — |

## Build-ready check (derived)

**Build-ready — and built.** **14 of 14 in-scope concerns at `contract-grade`, published.** Both gates passed: `doc-maturity-auditor` clean (findings fixed) and `drift-detector` — every drift finding was `code-ahead` (doc-stale) and has been reconciled; zero code defects. The concrete backlog — Delivery `REQ-SLICE-PLAN` rows 1–7 (local-gate mirror → guards/defect fix → read-failure fix → modal inertness → health/logging/vendor hygiene → coverage batch → E2E battery) — has **landed in full**. **Doc-ahead delta, not yet built:** session rename (`API-RENAME-SESSION`, `EVT-WS-RENAMED`, `CONTROL-RENAME`, `INV-SESSION-RENAME-PRESERVES`, rename paths of `INV-SESSION-NAME-*` incl. the code-point count of `INV-SESSION-NAME-MAXLEN-64`) — next: `implementation-planner`. `Verified` is separately withheld until the ratified-manual release smoke records at the next tag (Delivery `REQ-RELEASE-GATE`). Lifecycle unchanged: per-concern `doc-levelup` → `doc-maturity-auditor` → `drift-detector` → build-ready.

## Capability map (coarse index over fine contracts)

- **CAP-SESSION-MGMT** — `ENTITY-SESSION` · `API-LIST/CREATE/RENAME/KILL-SESSION`, `API-WS-SESSION` · `EVT-WS-INPUT/RESIZE/OUTPUT/CLOSED/DISPLACED/RENAMED` · `LIB-TERMINAL-ADAPTER`, `LIB-SESSION-MANAGER` · `SCREEN-LANDING`, `SCREEN-SESSION`, `CONTROL-RENAME`
- **CAP-PRESET-MGMT** — `ENTITY-PRESET`, `ENTITY-PRESET-STORE` · `API-GET/PUT-PRESETS`, `API-USE-PRESET` · `LIB-PRESET-MANAGER`, `LIB-PRESET-UI` · `CONFIG-PRESET-FILE`
- **CAP-NOTES** — `ENTITY-NOTE-TAB` · `LIB-NOTE-EDITOR` · `OUT-NOTES-EXPORT` (client-only by policy)
- **CAP-APP-HOSTING** — `ROUTE-LANDING-PAGE`, `ROUTE-SESSION-PAGE`, `ROUTE-STATIC-ASSETS` · `ENV-DEV/PROD` · `CONFIG-PORT`

## Machine artifacts

- [`manifest.yaml`](./manifest.yaml) — source of truth (traits, scope, rungs, out-of-scope sub-aspects with `absent`/`deferred` kinds).
- [`bindings.yaml`](./bindings.yaml) — contract→code map, minted at `c544a3c` (all IDs **coined** — no `DICT:` annotations recovered); enables `drift-detector`/`implementation-planner`.
- [`build-status.md`](./build-status.md) — Verified/implementation ledger (Delivery-owned; seeded to unverified-baseline — green suites are candidate evidence only).

## Open state at handoff (summary — full register in the report)

**Confirmed-adjudicated during interview:** notes=client-only-absent · trusted-network=no-auth-by-design · persona=dev-operator-daily-success · drop-on-full=deliberate · usePreset-partial-envelope=as-is · name≤64=**backend defect owed** · presets.json=seed-not-config-API · SPEC.md=superseded · authorship=model-authored. **DocLevelup pass:** trunk-based+v*-tags · 0.0.x patch-only semver · immutable tags / fix-forward, **no rollback** · owner=release approver+smoke runner, passes recorded in build-status release ledger · in-repo record declared the tracker · MIT permanent · SOURCE:-retro-fit=resolved to zero (provenance register empty by fact) · detection-pass=run, honest residual recorded (no corpus-verbatim matching; never "cleared") · /healthz+compose healthcheck & logging-limits=owed slices · **a11y announcement+hygiene fixes=excluded by decision** (not gaps) · bottleneck-analysis & load-profiles scoped out · whitespace-name=**fix: trim+reject** (`INV-SESSION-NAME-TRIM`) · MRU-PUT=**ratified full-store replace** (not a defect) · release smoke=**ratified-manual runbook** · pre-ledger tags v0.0.1–v0.0.6=permanently uncertified.

**Gap ledger:** all owed *work* has landed — real-flow E2E battery (`frontend/e2e/`, 20 specs, incl. mobile project) · name MAXLEN + trim backend guards · name-trim/resize/split/reconnect budget-guard tests · `/healthz` + compose healthcheck + logging limits · vendor checksums + `make verify-vendor` · visible landing/preset read-errors · modal focus-trap · preset-perms + atomic-write proofs. Remaining honest limits are `[FUTURE-SCOPE]`, not debt: detection-pass corpus-verbatim matching (tool unavailable) · backup cadence (deferred by decision).

**Note:** SPEC.md is superseded by this set (S-1/S-2/S-3/S-8). The working tree was **dirty** at excavation (`frontend/js/terminal.js`) — provenance smell.
