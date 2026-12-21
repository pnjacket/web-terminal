---
artifact: product-doc
role: concern
concern-id: observability-and-monitoring
behavior: module
trigger: deployed_service
in-scope-subaspects: [per-component-telemetry, log-audit-retention]
current-rung: contract-grade
status: published
version: 0.4.0
---

# Observability & Monitoring — web-terminal

> Stdout logging is the whole story — by owner decision it is all there is and all that is owed. Triggered by `deployed_service`; the other sub-aspects are scoped out as absent.

## Purpose & Scope

Web-terminal emits plain-text logs to stdout/stderr (chi's request-logger and panic-recovery middleware; standard-library logger lines for session spawn, PTY and WebSocket errors, WebSocket client attach/detach/displacement, and preset-persist failures). There are no metrics, traces, alerts, dashboards, or an audit trail. This concern records the telemetry that exists and its (host-managed) retention, and scopes out the rest.

## Non-goals / Out-of-scope

All **absent** — by owner decision nothing is owed (single-user, single-container, trusted-network personal tool):
- `alerting-rules` — absent: the operator notices through use / host liveness ad hoc.
- `dashboards` — absent.
- `slis-slos` — absent: no availability target promised (`SUCCESS-USAGE-DAILY` is a test-only product outcome, not an SLO).
- `audit-trail-mechanism` — absent: no audit subject under the trusted-network / no-auth posture (there is no user identity to audit).

## Requirements

- **REQ-TELEMETRY — see `TELEMETRY-HTTP-ACCESS`, `TELEMETRY-APP-LOG`.** Access logging for every HTTP request (chi request logger) plus standard-library logger app/error lines at PTY spawn/read failure, WS upgrade/write failure, WS client attach/detach/displacement, and preset-persist failure. stdout/stderr only; no structured logging (mixed line formats — Smell class: cross-cutting inconsistency, minimal stakes). Correlation id: absent by acceptance (see Open Questions).
- **REQ-RETENTION — `LOG-RETENTION`.** Retention and rotation are delegated to the container runtime / host logging driver; the app stores no logs and writes none to disk. The delegation is **bounded at the deploy artifact**: the compose file sets logging limits on the service (json-file, max size 5m, max 3 files).
- **REQ-HEALTH — `TELEMETRY-HEALTH`.** A **`/healthz` endpoint** (`API-HEALTHZ`: 200 while the process serves; no external probes) and a compose **healthcheck** pointing at it, so restart loops under the `unless-stopped` policy are visible in `docker ps`.

## Open Questions

- None. Correlation id → **absent by acceptance** (owner decision: session ids (in app log lines and access-log request paths) and timestamps are greppable enough for one operator; session names are not used for correlation because a rename changes them mid-session; structured logging and ids are not promised).

## Dependencies & Cross-references

- Emitters: `COMPONENT-API-SERVER` (chi middleware; the session, WebSocket and preset handlers' app lines), `COMPONENT-PTY-HOST` (Architecture); `API-*`/`EVT-WS-*` paths carry the logged traffic (Interfaces).
- Retention delegated to host: Operations `ENV-PROD`/`RUNBOOK-*`; `DEPLOY-SPEC` (compose json-file logging, 5m × 3).
- Absence of SLOs here is consistent with Performance (no `perf-targets`) and the manual Delivery `REQ-RELEASE-GATE` (no post-deploy signal loop, by design).

## Examples / Worked scenarios

*A preset save fails:* the preset store's atomic file write returns an error → the preset handler writes a `preset persist failed` line to stderr → visible via `docker compose logs web-terminal`; 500 returned to the client (`API-PUT-PRESETS` error). Nothing else records it (no metrics, no alert) — matches the `LOG-RETENTION` delegation.

## Design Decisions

| Decision | Rationale |
|---|---|
| stdout logs only, no metrics/tracing | Single container; `docker logs` is adequate for one operator; metrics would be unmonitored ceremony. Owner decision. |
| Retention delegated to host | Standard container discipline; keeps the app stateless about log storage. |
| Health endpoint + compose healthcheck | Makes a restart loop visible without external probes. |

## Contracts

- `TELEMETRY-HTTP-ACCESS` — every HTTP request logged at access level via chi's request-logger middleware (with its panic-recovery middleware) on the router. Realizes `COMPONENT-API-SERVER`. Text format only.
- `TELEMETRY-APP-LOG` — app/error events — `spawn failed`, `PTY read error`, `WS upgrade error`, `WS write error`, `WS client attached`, `WS client detached`, `WS client displaced`, `preset persist failed`, each naming the session or preset store it concerns — via the standard-library logger to stdout/stderr: `PTY read error` from the PTY host, every other line from the API server's session, WebSocket and preset handlers. Realizes `COMPONENT-API-SERVER`/`COMPONENT-PTY-HOST`. **Check:** integration tests force each failure or client event and assert its line in the captured log (bound in the binding map). Mixed formats tolerated (smell noted); correlation id `absent` by acceptance.
- `TELEMETRY-CLIENT` — browser side: **no telemetry emitted** — a handful of ad-hoc console errors visible only in devtools; read failures show visible error states (Architecture `PATTERN-ERROR`), so nothing user-facing depends on this row. `n/a` row: no telemetry pipeline exists to receive anything.
- `LOG-RETENTION` — the app persists no logs; retention and rotation are owned by the container runtime / host logging driver (Operations `ENV-PROD`), bounded by the compose logging limits (json-file 5m × 3; REQ-RETENTION).
- `TELEMETRY-HEALTH` — `/healthz` returns 200 whenever the process serves (no external probes), with a compose healthcheck pointed at it, making `unless-stopped` restart loops visible in `docker ps`. Realizes `COMPONENT-API-SERVER`; the route is `API-HEALTHZ` (REQ-HEALTH).

## Acceptance criteria

**Contract-grade self-assessment** (bar: per-component signals + SLOs/SLIs + alert rules + audit per policy + retention — scoped to what the risk pulled in):

- Per-`COMPONENT-*` signal coverage: `COMPONENT-API-SERVER` → `TELEMETRY-HTTP-ACCESS` + `TELEMETRY-APP-LOG`; `COMPONENT-PTY-HOST` → `TELEMETRY-APP-LOG`; `COMPONENT-SESSION-MGR`/`COMPONENT-PRESET-MGR`/`COMPONENT-STATIC-HOST` emit nothing of their own (lifecycle events surface through their collaborators' lines — stated, not omitted); frontend plane → `TELEMETRY-CLIENT` (`n/a` row) ✓.
- `slis-slos` / `alerting-rules` (incl. its complete-routing-row rule — vacuous here) / `dashboards` / `audit-trail-mechanism` — **absent** with recorded bases (Non-goals); no unguarded-SLO omission possible since no SLO exists ✓.
- Retention: `LOG-RETENTION` = delegation contract with the compose-level bound (json-file 5m × 3) ✓.
- Health: `TELEMETRY-HEALTH` specified with its route `API-HEALTHZ` and the compose healthcheck ✓.
- **Residuals:** none; `Verified` for the health signal = healthcheck green at the next release check.
