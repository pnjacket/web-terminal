---
artifact: product-doc
role: concern
concern-id: performance-and-scalability
behavior: module
trigger: perf_scale_needs
in-scope-subaspects: [resource-budgets]
current-rung: contract-grade
status: published
version: 0.4.0
---

# Performance & Scalability — web-terminal

> Coded resource budgets are the whole performance contract; there is no SLA and no target, by owner decision. A mostly scoped-out concern, Contract-grade on its narrow in-scope surface. Triggered by `perf_scale_needs`.

## Purpose & Scope

Single-user tool; the only performance-relevant facts are **coded caps** (scrollback 1 MiB, per-client output queue 256 messages, reconnect backoff, poll intervals) that bound memory and behavior. These *are* the resource budgets. `bottleneck-analysis` is scoped out (`[FUTURE-SCOPE]`); the one real hot spot (a slow client and drop-on-full) is noted in `POLL-INTERVALS` and the budget rows for the partition record only. No targets, no scaling model.

## Non-goals / Out-of-scope

- `perf-targets` — **absent** (owner decision): no SLA, no latency or throughput promise; single-user best-effort.
- `scaling-strategy-capacity-model` — **absent**: no multi-user or horizontal story; `CONFIG-PORT` serves one low-QPS operator.
- `load-profiles` — **absent**: no workload model beyond "one human typing" (load noted, not modeled).
- `bottleneck-analysis` — **absent** (owner decision): no analysis activity here; the one known hot spot (a slow or backpressured WS client) is decided where it lives — `ADR-0004` (Architecture) — and only referenced below.

*(Part 9 residual-scope checklist: these four published keys are precisely the manifest's `out_of_scope_subaspects` for this concern; the sole in-surface (`resource-budgets`) is fully asserted above and below, so the concern is not flagged as inflated.)*

## Requirements

- **REQ-BUDGET-SCROLLBACK — realizes `INV-SCROLLBACK-CAP-1MB`.** Per-session output buffered in memory is capped at 1 MiB (2^20 bytes), oldest truncated → bounded memory regardless of session runtime. Aggregate memory ≈ 1 MiB × concurrent sessions (operator count, tiny).
- **REQ-BUDGET-OUTCHAN — realizes `ADR-0004`.** Each connected client has an output queue of 256 messages; when it is full, output for that client is dropped (the PTY read never blocks; scrollback stays authoritative; reconnect replays). Trades liveness for stability.
- **REQ-BUDGET-RECONNECT — realizes `INV-WS-RECONNECT-POLICY`.** Client reconnect ≤10 attempts, exponential backoff capped at 10 s → bounds reconnection load.
- **REQ-BUDGET-POLL — `POLL-INTERVALS`.** Landing list refresh 5 s; session status refresh 5 s; 500 ms debounced localStorage save; 30 s WS ping / 60 s pong deadline. Feel-chosen values, **accepted** by owner decision — behavior bounds, not targets.
- **REQ-BUDGET-ENVELOPE — the capacity envelope (this concern's whole owned surface):** per-session ≤ ~1 MiB scrollback + the small per-connection output queue + baseline process RSS; aggregate ≈ baseline + 1 MiB × sessions (operator scale: a handful of sessions). **Realization boundary (per spec): Performance owns this envelope; Operations realizes it — the realization is *no* compose resource limits, accepted** (single container on the operator's host; runaway protection comes from the coded caps, not the runtime). `measurement-hooks` row: `n/a` — Observability (11.11) is in scope, and with `perf-targets` absent there is nothing to measure; hooks would materialize only if a `PERF-###` target is ever minted.

*(The slow-client hot spot is a decision fact owned by `ADR-0004` (Architecture): drop-on-full protects the PTY loop. Under `bottleneck-analysis`'s scope-out this concern only references it, per the reference-don't-copy rule.)*

## Open Questions

- None.

## Dependencies & Cross-references

- Budgets realized as invariants: `INV-SCROLLBACK-CAP-1MB`, `INV-WS-RECONNECT-POLICY` (Domain) via `ADR-0004` (Architecture).
- Buffers in `COMPONENT-PTY-HOST`/`COMPONENT-SESSION-MGR`/`COMPONENT-FRONTEND-APP` (Architecture).
- Absence of SLOs here ↔ Observability `slis-slos` absent; no perf test in Quality.

## Examples / Worked scenarios

*Long noisy session:* `find / -name x` on a huge FS streams far past 1 MiB to the terminal → the scrollback ring keeps the last 1 MiB, older output rolls off → a client that can't keep up has frames dropped but the session and scrollback stay consistent (`ADR-0004`, referenced) → a later reconnect replays the retained 1 MiB. Behavior as designed (`REQ-BUDGET-SCROLLBACK`).

## Design Decisions

| Decision | Rationale |
|---|---|
| Fixed 1 MiB per-session scrollback | Bounds memory with zero config; ample for interactive shells, truncation acceptable (`ADR-0004` sibling). |
| Drop-on-full (bounded queue), not unbounded buffering / flow control | Protects the PTY read loop and server memory from a stalled client; scrollback and replay heal. |
| No perf targets/SLAs | Single-user personal tool; promises nothing measurable, by owner decision. |

## Contracts

- `POLL-INTERVALS` — landing list 5 s; session status 5 s; localStorage save debounce 500 ms; WS ping 30 s; pong deadline 60 s. Realized in the landing page, the session page, the notes panel and the WS handler. No invariant asserted (accepted).

*(Resource budgets of this concern are **realized** by cross-contracted invariants and ADRs — `INV-SCROLLBACK-CAP-1MB`, `INV-WS-RECONNECT-POLICY`, `ADR-0004` — not re-minted here (owned-once, Part 5); `POLL-INTERVALS` is the one performance-native contract.)*

Budget-regression guards: constant assertions that the scrollback cap is 2^20 bytes (session manager), the per-client output queue holds 256 messages (WS handler), and client reconnect stays within ≤10 attempts / 10 s cap — unit tests protecting `REQ-BUDGET-SCROLLBACK`/`-OUTCHAN`/`-RECONNECT` against silent drift.

## Acceptance criteria

**Contract-grade self-assessment** (bar right-sized to scope: with `perf-targets`/`load-profiles`/`scaling`/`bottleneck-analysis` recorded absent-with-basis — the analysis fact living at `ADR-0004` — the in-surface is `resource-budgets`, and it must be a stated, assertable envelope with the ownership boundary respected):

- Every budget names its metric, coded value, owning `INV`/`ADR`, and behavior ✓ (no threshold invented that no one promised).
- Envelope stated with the Perf↔Ops realization boundary explicit (no compose limits = realization fact) ✓; measurement-hooks `n/a` row justified ✓.
- Observable checks defined for the whole in-surface: the constant-guard tests make every budget assertion buildable — no guessing ✓.
- Part 9 partition complete (in/out keys accounted, published-key checklist row intact) ✓.
- **Residuals:** none; `Verified` n/a — no load test exists or is promised.
