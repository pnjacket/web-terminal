---
artifact: product-doc
role: concern
concern-id: observability-and-monitoring
behavior: module
trigger: deployed_service
in-scope-subaspects: [per-component-telemetry, log-audit-retention]
current-rung: contract-grade
status: published
version: 0.3.1
---

# Observability & Monitoring — web-terminal

> Stdout logging is the whole story — interview-confirmed as "all there is and is owed." Triggered by `deployed_service`; the other sub-aspects are scoped out as absent.

## Purpose & Scope

Web-terminal emits plain-text logs to stdout/stderr (chi `Logger`+`Recoverer` middleware; scattered `log.Printf` for PTY/spawn/WS errors). There are no metrics, traces, alerts, dashboards, or an audit trail. This concern records the telemetry that exists and its (host-managed) retention, and honestly scopes out the rest.

## Non-goals / Out-of-scope

All **absent** — interview-confirmed nothing is owed (single-user, single-container, trusted-network personal tool):
- `alerting-rules` — absent: operator notices via using it / host liveness ad hoc.
- `dashboards` — absent.
- `slis-slos` — absent: no availability target promised (`SUCCESS-USAGE-DAILY` is a test-only product outcome, not an SLO).
- `audit-trail-mechanism` — absent: no audit subject under the trusted-network / no-auth posture (there is no user identity to audit).

## Requirements

- **REQ-TELEMETRY — see `TELEMETRY-HTTP-ACCESS`, `TELEMETRY-APP-LOG`.** Access logging for every HTTP request (chi Logger) + `log.Printf` app/error lines at PTY spawn/read-failure, WS accept/write-failure, and preset-persist failure. stdout/stderr only; no structured logging (mixed `log.Printf` formats — Smell class: cross-cutting inconsistency, minimal stakes). Correlation id: absent by acceptance (see Open Questions closure).
- **REQ-RETENTION — `LOG-RETENTION`.** Retention/rotation delegated to the container runtime / host logging driver; the app stores no logs and writes none to disk. Decided this pass: the delegation must be **bounded at the deploy artifact** — `docker-compose.yml` sets `logging:` limits on the service (json-file `max-size: 5m`, `max-file: 3`). **Landed.**
- **REQ-HEALTH — `TELEMETRY-HEALTH`.** Decided this pass (operator): a **`/healthz` endpoint** (200 while the process serves; no external probes) and a compose **`healthcheck`** pointing at it, so `restart: unless-stopped` loops become visible in `docker ps`. **Landed**: route in `backend/api/routes.go` (`TestHealthz200`), compose healthcheck (wget loop) verified green against the built artifact; `API-HEALTHZ` **minted** with the slice and bound in `bindings.yaml`.

## Open Questions

- None. Correlation id → **absent by acceptance** (owner decision this pass: session ids (in app log lines and access-log request paths) + timestamps are greppable enough for one operator; session names are not used for correlation because a rename changes them mid-session; structured logging/ids never promised). Health + logging-limits: decided **and landed**, not questions.

## Dependencies & Cross-references

- Emitters: `COMPONENT-API-SERVER` (chi middleware), `COMPONENT-PTY-HOST`, `COMPONENT-PRESET-MGR` (Architecture); `API-*`/`EVT-WS-*` paths carry the logged traffic (Interfaces).
- Retention delegated to host: Operations `ENV-PROD`/`RUNBOOK-*`; `DEPLOY-SPEC` (`logging:` json-file 5m×3 set).
- Absence-of-SLO here is consistent with Performance (no `perf-targets`) and the ratified-manual Delivery `REQ-RELEASE-GATE` (no post-deploy signal loop, by design).

## Examples / Worked scenarios

*A preset save fails:* `putPresets` → `writeAtomic` error → `log.Printf("...: %v")` to stderr → visible via `docker compose logs web-terminal`; 500 returned to client (`API-PUT-PRESETS` error). Nothing else records it (no metrics/alert) — matches `LOG-RETENTION` delegation.

## Design Decisions

| Decision | Rationale |
|---|---|
| stdout logs only, no metrics/tracing | Single container; `docker logs` is adequate for one operator; metrics would be unmonitored ceremony. Interview-confirmed. |
| Retention delegated to host | Standard container discipline; keeps app stateless about log storage. |

## Contracts

- `TELEMETRY-HTTP-ACCESS` — every HTTP request logged at access level via chi `middleware.Logger` (+ `Recoverer` for panics) in `routes.go`. Realizes `COMPONENT-API-SERVER`. Text format only.
- `TELEMETRY-APP-LOG` — app/error events (`spawn failed`, `PTY read error`, `WS write error`, `preset persist failed`, `WS client …`) via `log.Printf` to stdout/stderr across `pty.go`/`ws.go`/`presets.go`. Realizes `COMPONENT-PTY-HOST`/`COMPONENT-PRESET-MGR`. Mixed formats = tolerated (smell noted); correlation id `absent` by acceptance.
- `TELEMETRY-CLIENT` — browser-side: **no telemetry emitted** — a handful of ad-hoc `console.error` calls visible only in devtools; the former silent read-failure path is fixed (visible error states per Architecture `PATTERN-ERROR`), so nothing user-facing depends on this row. As-built `n/a` row: no telemetry pipeline exists to receive anything.
- `LOG-RETENTION` — app persists no logs; retention/rotation owned by container runtime/host logging driver (Operations `ENV-PROD`), bounded by compose `logging:` limits (json-file 5m × 3, **landed**; REQ-RETENTION).
- `TELEMETRY-HEALTH` — `/healthz` returns 200 whenever the process serves (no external probes) + compose `healthcheck` pointed at it, making `restart: unless-stopped` loops visible in `docker ps`. Realizes `COMPONENT-API-SERVER`. **Landed** — endpoint + healthcheck live, `docker ps` shows healthy against the compose artifact; `API-HEALTHZ` minted and bound (REQ-HEALTH).

## Acceptance criteria

**Contract-grade self-assessment** (bar: per-component signals + SLOs/SLIs + alert rules + audit per policy + retention — scoped to what the risk pulled in):

- Per-`COMPONENT-*` signal coverage: `COMPONENT-API-SERVER` → `TELEMETRY-HTTP-ACCESS`; `COMPONENT-PTY-HOST`/`COMPONENT-PRESET-MGR` → `TELEMETRY-APP-LOG`; `COMPONENT-SESSION-MGR`/`COMPONENT-STATIC-HOST` emit nothing of their own (lifecycle events surface through their collaborators' lines — stated, not omitted); frontend plane → `TELEMETRY-CLIENT` (`n/a` as-build row) ✓.
- `slis-slos` / `alerting-rules` (incl. its complete-routing-row rule — vacuous here) / `dashboards` / `audit-trail-mechanism` — **absent** with recorded bases (Non-goals); no unguarded-SLO omission possible since no SLO exists ✓.
- Retention: `LOG-RETENTION` = delegation contract with the compose-bound bound **in place** (json-file 5m × 3) ✓.
- Health: `TELEMETRY-HEALTH` spec'd **and built** (endpoint + compose healthcheck green); `API-HEALTHZ` minted with the slice and bound in `bindings.yaml` ✓.
- **Residuals:** none — both former slices (`REQ-HEALTH`, compose `logging:` limits) landed with bindings; `Verified` for the health signal = healthcheck green at the next release check.
