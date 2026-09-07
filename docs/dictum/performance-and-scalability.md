---
artifact: product-doc
role: concern
concern-id: performance-and-scalability
behavior: module
trigger: perf_scale_needs
in-scope-subaspects: [resource-budgets]
current-rung: contract-grade
status: published
version: 0.3.0
---

# Performance & Scalability — web-terminal

> Coded resource budgets are the whole performance contract; interview-confirmed no SLA/targets. Mostly-scoped-out concern, Contract-grade reachable on the narrow in-scope surface. Triggered by `perf_scale_needs`.

## Purpose & Scope

Single-user tool; the only performance-relevant facts are **coded caps** (scrollback 1 MiB, output channel 256, reconnect backoff, poll intervals) that bound memory/behavior. These *are* the resource budgets. `bottleneck-analysis` is scoped out (`[FUTURE-SCOPE]`); the one real hot spot (a slow client + drop-on-full) is noted in `POLL-INTERVALS`/budget rows for the partition record only. No targets, no scaling model.

## Non-goals / Out-of-scope

- `perf-targets` — **absent** (interview-confirmed): no SLA, no latency/throughput promise; single-user best-effort.
- `scaling-strategy-capacity-model` — **absent**: no multi-user/horizontal story; `CONFIG-PORT` serves one low-QPS operator.
- `load-profiles` — **absent**: no workload model beyond "one human typing" (load noted, not modeled).
- `bottleneck-analysis` — **absent** (DocLevelup-confirmed): no analysis activity here; the one known hot spot (slow/backpressured WS client) is already adjudicated where it lives — `ADR-0004` (Architecture) — and merely referenced below.

*(Part 9 residual-scope checklist: these four published keys are precisely the manifest's `out_of_scope_subaspects` for this concern; the sole in-surface (`resource-budgets`) is fully asserted above/below, so the concern is not flagged as inflated.)*

## Requirements

- **REQ-BUDGET-SCROLLBACK — realizes `INV-SCROLLBACK-CAP-1MB`.** Per-session output buffered in memory capped at 1 MiB, oldest truncated → bounded memory regardless of session runtime (`maxScrollback=1<<20`). Aggregate memory ≈ 1 MiB × concurrent sessions (operator count, tiny).
- **REQ-BUDGET-OUTCHAN — realizes `ADR-0004`.** Per-connected-client `outChan` = 256 messages; on full, output for that client is dropped (PTY read never blocks; scrollback stays authoritative; reconnect replays). Trades liveness for stability.
- **REQ-BUDGET-RECONNECT — realizes `INV-WS-RECONNECT-POLICY`.** Client reconnect ≤10 attempts, exponential backoff capped 10 s → bounds reconnection load.
- **REQ-BUDGET-POLL — `POLL-INTERVALS`.** Landing list refresh 5 s; session status refresh 5 s; 500 ms debounced localStorage save; 30 s WS ping / 60 s pong deadline. Feel-chosen values **accepted** (owner decision this pass) — behavior bounds, not targets; closes the last `[REVISIT]`.
- **REQ-BUDGET-ENVELOPE — the capacity envelope (this concern's whole owned surface):** per-session ≤ ~1 MiB scrollback + small per-connection `outChan` buffer + baseline process RSS; aggregate ≈ baseline + 1 MiB × sessions (operator-scale: sessions ≤ handful). **Realization boundary (per spec): Performance owns this envelope; Operations realizes it — realization = *no* compose `resources:` limits, accepted** (single container on the operator's host; runaway protection comes from the coded caps, not the runtime). `measurement-hooks` row: `n/a` — Observability (11.11) is in scope, and with `perf-targets` absent there is nothing to measure; hooks would materialize only if a `PERF-###` target is ever minted.

*(The slow-client hot spot — previously carried here as a requirement — is a decision fact owned by `ADR-0004` (Architecture): drop-on-full protects the PTY loop. Under `bottleneck-analysis`'s scope-out this concern only references it, per the reference-don't-copy rule.)*

## Open Questions

- None — poll-interval question closed (accepted as feel-chosen, REQ-BUDGET-POLL). (Aggregate-memory question closed earlier: bounded by design.)

## Dependencies & Cross-references

- Budgets realized as invariants: `INV-SCROLLBACK-CAP-1MB`, `INV-WS-RECONNECT-POLICY` (Domain) via `ADR-0004` (Architecture).
- Buffers in `COMPONENT-PTY-HOST`/`COMPONENT-SESSION-MGR`/`COMPONENT-FRONTEND-APP` (Architecture).
- Absence of SLOs here ↔ Observability `slis-slos` absent; no perf test in Quality.

## Examples / Worked scenarios

*Long noisy session:* `find / -name x` on a huge FS streams far past 1 MiB to the terminal → scrollback ring keeps last 1 MiB, older output rolls off → a client that can't keep up has frames dropped but the session and scrollback stay consistent (`ADR-0004`, referenced) → a later reconnect replays the retained 1 MiB. Behavior as designed (`REQ-BUDGET-SCROLLBACK`).

## Design Decisions

| Decision | Rationale |
|---|---|
| Fixed 1 MiB per-session scrollback | Bounds memory with zero config; ample for interactive shells, truncation acceptable (`ADR-0004` sibling). |
| Drop-on-full (bounded channel), not unbounded buffering / flow control | Protects the PTY read loop + server memory from a stalled client; scrollback+replay heal. |
| No perf targets/SLAs | Single-user personal tool; promises nothing measurable by design (interview-confirmed). |

## Contracts

- `POLL-INTERVALS` — landing list 5 s; session status 5 s; localStorage save debounce 500 ms; WS ping 30 s; pong deadline 60 s. Realized in `js/landing.js`, `js/session.js`, `api/ws.go`. No invariant asserted (accepted).

*(Resource budgets of this concern are **realized** by cross-contracted invariants/ADRs — `INV-SCROLLBACK-CAP-1MB`, `INV-WS-RECONNECT-POLICY`, `ADR-0004` — not re-minted here (owned-once, Part 5); `POLL-INTERVALS` is the one performance-native contract.)*

Budget-regression guards (**landed**, Quality `REQ-OVED-ORDER` step 1): constant assertions that `maxScrollback == 1<<20` (session manager), `outChan` capacity == 256 (pty/ws), and client reconnect bounds ≤10 attempts / 10 s cap — tests protecting (`backend/api/guard_internal_test.go`, `backend/session/guard_internal_test.go`, `frontend/js/test/policy.test.js`) `REQ-BUDGET-SCROLLBACK`/`-OUTCHAN`/`-RECONNECT` against silent drift. Now in place.

## Acceptance criteria

**Contract-grade self-assessment** (bar right-sized to scope: with `perf-targets`/`load-profiles`/`scaling`/`bottleneck-analysis` recorded absent-with-basis — the analysis fact living at `ADR-0004` — the in-surface is `resource-budgets`, and it must be a stated, assertable envelope with the ownership boundary respected):

- Every budget names its metric, coded constant, owning `INV`/`ADR`, and behavior ✓ (no threshold invented that no one promised).
- Envelope stated with the Perf↔Ops realization boundary explicit (no compose limits = realization fact) ✓; measurement-hooks `n/a` row justified ✓.
- Observable checks defined for the whole in-surface: the landed constant-guard tests make every budget assertion buildable — no guessing ✓.
- Part 9 partition remains complete (in/out keys accounted, published-key checklist row intact) ✓.
- **Residuals:** none — all three budget-guard tests landed and green; `Verified` n/a — no load test exists or is promised.
