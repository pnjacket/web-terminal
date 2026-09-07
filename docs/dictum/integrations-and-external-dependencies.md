---
artifact: product-doc
role: concern
concern-id: integrations-and-external-dependencies
behavior: module
trigger: third_party_deps
in-scope-subaspects: [per-external-contract, version-pinning, criticality, fidelity-substitution, failure-modes-fallback-degradation]
current-rung: contract-grade
status: published
version: 0.2.0
---

# Integrations & External Dependencies — web-terminal

> The 8 declared third-party libraries (4 Go, 4 browser) and how they're pinned, weighted, and substituted in tests. No external *services* — all integrations are libraries/vendored assets. Triggered by `third_party_deps`.

## Purpose & Scope

Web-terminal binds no external services at runtime (no DB, no API, no SaaS). Its "integrations" are compile/vendor-time libraries: creack/pty, go-chi/chi, google/uuid, gorilla/websocket (Go) and @xterm/xterm + fit + web-links addons + a CodeMirror-6 bundle (browser), plus a dev-only npm toolchain. This concern owns the `DEP-*` register, pinning/criticality, and the fidelity-substitution map Quality relies on.

## Non-goals / Out-of-scope

- `data-mapping` — **absent** (interview-confirmed): no external service to map data to/from; deps are in-process libraries and prebuilt assets.
- **Runtime dynamic external calls** — **absent**: no outbound HTTP from the app at runtime (base image ships `openssh-client`/`ca-certificates` for the *user's* shell, not the app). **owner-asserted negative** (grep-corroborated: no net/http *client* usage), not mere inference; Security `SEC-THREAT-MODEL` asserts zero egress.

## Requirements

- **REQ-DEPS — see `DEP-*` register.** 8 runtime build/Vendor deps, each with pin + license (mirrors Governance `POLICY-VENDOR-DECLARED`). Two pinning regimes: Go via `go.mod`/`go.sum` (cryptographic hash pin); browser via `Makefile` versions + `make vendor-frontend` (unpkg download) / `make vendor-codemirror` (docker node:20 + esbuild bundle) committed under `frontend/vendor/`.
- **REQ-CRITICALITY — spec vocabulary, per-dep below.** **app-fatal**: `DEP-GO-CHI`, `DEP-GO-WS` (no API surface without them); **capability-degrading**: `DEP-GO-PTY` (server serves; create/attach fail), `DEP-GO-UUID` (create fails), `DEP-XTERM` (terminal plane dead, page loads), `DEP-CODEMIRROR` (notes degrade); **fail-soft**: `DEP-XTERM-FIT`, `DEP-XTERM-WELINKS`. (Health/readiness keying: the `/healthz` is process-level only — Observability `REQ-HEALTH` — so no dep gates a probe today; field kept for the day one does.)
- **REQ-SUBST — see `DEP-SUBST-MAP`.** At merge-gate fidelity, only the **PTY** is substituted (Quality `MockSpawnFn`); all other libs run **real in every environment**. CodeMirror is mocked in vitest *unit* tests only (`INV-NOTE-*` logic is CM-independent).
- **REQ-VENDOR-INTEGRITY — checksum-verified vendoring (owner decision; **LANDED**).** Historically `make vendor-frontend` fetched from unpkg with no integrity check and `make vendor-codemirror` built from unpinned `npm i codemirror`. Now: sha256 pinfile `frontend/vendor/checksums.txt` over every vendored artifact + `make verify-vendor` (all OK), CM versions pinned in the Makefile (state 6.7.4 / view 6.43.11 / commands 6.11.0 / language 6.12.4 / lang-markdown 6.5.2 / one-dark 6.1.3 / search 6.7.2 / language-data 6.5.2, esbuild 0.28.2) — both holes closed. No runtime exposure (artifacts reviewed at commit).
- **REQ-DEP-WATCH — frozen-maintenance watch items (decided):** `DEP-GO-WS`, `DEP-GO-CHI` are effectively frozen. Not accepted-blankly: **migration trigger recorded — on any real CVE or breakage, migrate (`net/http` stdlib routing / actively maintained WS lib)**; scanners (govulncheck/Trivy) are the standing watch.
- **REQ-FAILMODE — see failure-modes below.** No runtime external call => almost no runtime degradation surface; failure modes are about build/vendor-time and library-boundary errors.

## Open Questions

- None — all three adjudicated and **landed**: vendor integrity → checksum slice landed (`REQ-VENDOR-INTEGRITY`); CM pinning → landed (Makefile pins); frozen deps → watch items with migration trigger (`REQ-DEP-WATCH`).

## Dependencies & Cross-references

- `DEP-*` licenses → Governance `POLICY-VENDOR-DECLARED` / `POLICY-OUTBOUND-LICENSE`.
- `DEP-SUBST-MAP` realized by Quality `MockSpawnFn` / test-stage fidelity; Security `SEC-SCANNING` scans all deps.
- Consumed by: `COMPONENT-PTY-HOST` (`DEP-GO-PTY`), `COMPONENT-API-SERVER` (`DEP-GO-CHI`,`DEP-GO-WS`,`DEP-GO-UUID`), `COMPONENT-FRONTEND-TERMINAL` (`DEP-XTERM*`), `LIB-NOTE-EDITOR` (`DEP-CODEMIRROR`).
- Base images (`alpine:3.19`, `golang:1.26-alpine`) are Ops `DEPLOY-SPEC` infra; not owned as app deps, noted.

## Examples / Worked scenarios

*PTY substitution end-to-end:* CI runs `go test -tags dev` → `api.newTestServer` builds the real chi router but `NewManagerWithSpawnFn(MockSpawnFn)` swaps `pty.Start` for a fake → `TestWSEchoRoundTrip` exercises real WS framing + real handler + real scrollback, only the OS PTY faked. Demonstrates `DEP-SUBST-MAP` (PTY real→fake, WS/chi real).
*Degradation:* xterm `addon-web-links` fails to load → terminal still renders/accepts input (`DEP-XTERM-WELINKS` non-core, onerror swallowed at `<script>` level by absence, not coded handling) → linkification lost, terminal works.

## Design Decisions

| Decision | Rationale |
|---|---|
| Vendor browser libs into git (no CDN at runtime) | Offline/self-host-friendly + same-origin (no third-party network at runtime, ties `SEC-THREAT-MODEL`). |
| Only the PTY is test-substituted | It's the single hostile OS dependency; every other lib is deterministic/hermetic enough to run real in CI. (`ADR` context: Security `SEC-EXEC-SCOPE`.) |
| No external service integrations | Product scope is a self-contained host tool; keeps `data-mapping` absent. |

## Contracts

Dependency register (each: pin mechanism · license · role · criticality · auth · substitution). **Auth field rule: every dependency is an in-process library/vendored asset — `auth: n/a — no credential surface` uniformly** (no service tokens to handle; Security `SEC-SECRETS-NONE`).

- `DEP-GO-PTY` — `creack/pty v1.1.21`; `go.sum` hash-pin; MIT; terminal PTY spawn/resize (`COMPONENT-PTY-HOST`); **capability-degrading** (server serves; create/attach fail). Substituted at merge tier (`MockSpawnFn`); real elsewhere. Failure mode: spawn error → 500 + logged (`ERR-CREATE-FAILED`).
- `DEP-GO-CHI` — `go-chi/chi/v5 v5.1.0`; go.sum; MIT; HTTP router + Logger/Recoverer (`COMPONENT-API-SERVER`); **app-fatal**. Real everywhere. Frozen-maintenance watch item w/ migration trigger (`REQ-DEP-WATCH`).
- `DEP-GO-UUID` — `google/uuid v1.6.0`; go.sum; BSD-3; session IDs (`API-CREATE-SESSION`); capability-degrading (create fails).
- `DEP-GO-WS` — `gorilla/websocket v1.5.3`; go.sum; BSD-2; WS upgrade/frames (`COMPONENT-API-SERVER`/`EVT-WS-*`); **app-fatal**. Real everywhere. Frozen-maintenance watch item w/ migration trigger.
- `DEP-XTERM` — `@xterm/xterm 5.5.0`; `frontend/vendor/` (Makefile pin `5.5.0`, unpkg download — integrity-checked via `checksums.txt` + `make verify-vendor` (`REQ-VENDOR-INTEGRITY` landed)); MIT; terminal emulator (`LIB-TERMINAL-ADAPTER`); capability-degrading (terminal plane; page loads around it — load failure currently silent ⚠, rides `PATTERN-ERROR` family honesty). Real in all tiers (E2E exercises it for true).
- `DEP-XTERM-FIT` — `@xterm/addon-fit 0.10.0`; vendor/; MIT; auto-fit; **fail-soft** (mis-sized terminal, still usable).
- `DEP-XTERM-WELINKS` — `@xterm/addon-web-links 0.11.0`; vendor/; MIT; link detection; **fail-soft** (load failure degrades to plain text).
- `DEP-CODEMIRROR` — CodeMirror 6 bundle (state/view/commands/language/lang-markdown/one-dark/search/language-data; esbuild IIFE global `CM`); built via `make vendor-codemirror`; MIT; notes editor (`LIB-NOTE-EDITOR`); capability-degrading (notes tab). Pin **landed**: exact versions fixed in the Makefile (`REQ-VENDOR-INTEGRITY`). Unit-tier mock per `DEP-SUBST-MAP`.
- ~~`DEP-NPM-TOOLCHAIN`~~ — **superseded**: dev-only tooling is not a runtime `DEP-*` (spec rule); moved to Operations `TOOL-*` register (`TOOL-GO`/`TOOL-NODE`/`TOOL-VITEST`/`TOOL-PLAYWRIGHT`, 11.10). No references to retire.

Other:

- `DEP-SUBST-MAP` — merge-gate fidelity substitution table: **PTY (`DEP-GO-PTY`) → substituted by `MockSpawnFn`** (Quality `test-stage-fidelity-mapping`); every other `DEP-*` **real** in merge and release. CodeMirror mocked in vitest **unit** only. Own code always real (Part 10a substitution rule).

Failure modes / fallback:
- Build/vendor-time: unpkg or docker-node CM build unreachable → `make vendor-*` fails at authoring time, not runtime → no user-facing degradation.
- Library-boundary errors handled inline (PTY write error closes WS; preset-persist error → 500) — no circuit-breaker concepts (no external services).

## Acceptance criteria

**Contract-grade self-assessment** (bar per external: contract + auth + failure modes + fallback + criticality + fidelity substitution + version pin):

- 8 `DEP-*` rows each carry all seven fields (auth uniformly `n/a — no credential surface`, stated rather than omitted; substitution = `DEP-SUBST-MAP`, the blessed "external *is* the substitute in every env" shape for the 7 never-faked libs, real-substitute axis for PTY only) ✓.
- Criticality in spec vocabulary (app-fatal / capability-degrading / fail-soft), with the health-probe keying note (no probe gates deps yet — stated) ✓.
- Failure surface honest: no runtime services ⇒ degradation is build-time/vendor-time + library-boundary rows ✓; "no app egress" cross-validated by Security (`SEC-THREAT-MODEL`; the grep-basis now stands as an owner-asserted negative, scanners guard it).
- Toolchain register corrected to Ops `TOOL-*` (single-home rule) ✓.
- **Residuals:** none — `REQ-VENDOR-INTEGRITY` landed (pinfile + verify target + CM pins); watch items carry migration triggers, not debt; `Verified` = failure-handling tests green (Quality owed-order complete).
