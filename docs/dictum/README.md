<!-- DERIVED FROM manifest.yaml — regenerate whenever the manifest changes (the doc-maturity-auditor flags README↔manifest drift). The manifest is authoritative. -->

# web-terminal — Doc Set Index

**Dictum doc set** · standard `v1.2.0` · packaging: per-concern · granularity: `fine`
> Product: self-hosted browser terminal for a single developer-operator — shell sessions on the host plus per-session notes and shared command presets. Runs as one Go binary in a container on the operator's own server(s), trusted network, no in-app authN/authZ (by design). Sole decision-maker = operator.

## Traits

`interface_kinds: http · events · ui` · `interactive_ui` · `deployed_service` · `persists_data (file+localStorage)` · `third_party_deps (lib/vendor)` · `perf caps` · `security_risk: network` · `code_authorship: model-authored` · `commercial: no` · `regulated: no` · `multi_locale: no`

## Concerns & rungs (derived from manifest)

Maturity ladder: `absent → sketch → specified → contract-grade │ verified`. `target` is `contract-grade` for all in-scope concerns. This is doc maturity — **`verified` ≠ built** (capability build status lives in Delivery's Contracts, [delivery-process.md](./delivery-process.md)).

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

**14 of 14 in-scope concerns at `contract-grade`, published.** Build-readiness for a piece of work follows Delivery `REQ-BUILD-READY`: the maturity audit and the drift check pass clean, and every slice of the work's issue references contract-grade IDs. Capability `Verified` status is Delivery's build status; each release's smoke result is in that tag's GitHub release notes.

## Capability map (coarse index over fine contracts)

- **CAP-SESSION-MGMT** — `ENTITY-SESSION` · `API-LIST/CREATE/RENAME/KILL-SESSION`, `API-WS-SESSION` · `EVT-WS-INPUT/RESIZE/OUTPUT/CLOSED/DISPLACED/RENAMED` · `LIB-TERMINAL-ADAPTER`, `LIB-SESSION-MANAGER` · `SCREEN-LANDING`, `SCREEN-SESSION`, `CONTROL-RENAME`
- **CAP-PRESET-MGMT** — `ENTITY-PRESET`, `ENTITY-PRESET-STORE` · `API-GET/PUT-PRESETS`, `API-USE-PRESET` · `LIB-PRESET-MANAGER`, `LIB-PRESET-UI` · `CONFIG-PRESET-FILE`
- **CAP-NOTES** — `ENTITY-NOTE-TAB` · `LIB-NOTE-EDITOR` · `OUT-NOTES-EXPORT` (client-only by policy)
- **CAP-APP-HOSTING** — `ROUTE-LANDING-PAGE`, `ROUTE-SESSION-PAGE`, `ROUTE-STATIC-ASSETS` · `ENV-DEV/DEMO/PROD` · `CONFIG-PORT`

## Machine artifacts

- [`manifest.yaml`](./manifest.yaml) — source of truth (traits, scope, rungs, out-of-scope sub-aspects with `absent`/`deferred` kinds, tombstones, staleness).
- [`bindings.yaml`](./bindings.yaml) — contract→code map (read and written through `dbind`); feeds `drift-detector` and `implementation-planner`.

## Open state (summary)

Remaining markers are deliberate: `[FUTURE-SCOPE]` (detection-pass corpus-verbatim matching; backup cadence; security exposure-widening re-entry) and the `[REVISIT]`s held in their owning concerns.
