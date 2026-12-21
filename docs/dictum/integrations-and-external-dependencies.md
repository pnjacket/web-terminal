---
artifact: product-doc
role: concern
concern-id: integrations-and-external-dependencies
behavior: module
trigger: third_party_deps
in-scope-subaspects: [per-external-contract, version-pinning, criticality, fidelity-substitution, failure-modes-fallback-degradation]
current-rung: contract-grade
status: published
version: 0.3.0
---

# Integrations & External Dependencies — web-terminal

> The 8 declared third-party libraries (4 Go, 4 browser) and how they're pinned, weighted, and substituted in tests. No external *services* — all integrations are libraries or vendored assets. Triggered by `third_party_deps`.

## Purpose & Scope

Web-terminal binds no external services at runtime (no DB, no API, no SaaS). Its "integrations" are compile- and vendor-time libraries: creack/pty, go-chi/chi, google/uuid, gorilla/websocket (Go) and @xterm/xterm with its fit and web-links addons, plus a CodeMirror-6 bundle (browser). This concern owns the `DEP-*` register, pinning and criticality, and the fidelity-substitution map Quality relies on. Development tooling is registered under Operations' `TOOL-*` entries, not as `DEP-*`.

## Non-goals / Out-of-scope

- `data-mapping` — **absent** (owner decision): no external service to map data to or from; deps are in-process libraries and prebuilt assets.
- **Runtime dynamic external calls** — **absent**: no outbound HTTP from the app at runtime (the base image ships `openssh-client`/`ca-certificates` for the *user's* shell, not the app). An **owner-asserted negative**, corroborated by the absence of any HTTP-client use in the server; Security `SEC-THREAT-MODEL` asserts zero egress.

## Requirements

- **REQ-DEPS — see `DEP-*` register.** 8 runtime build/vendor deps, each with pin and license (mirrors Governance `POLICY-VENDOR-DECLARED`). Two pinning regimes: Go via the module checksums (cryptographic hash pin); browser via versions pinned in the build plus `make vendor-frontend` (unpkg download) / `make vendor-codemirror` (Node 20 container + esbuild bundle), with the resulting assets committed to the repository.
- **REQ-CRITICALITY — spec vocabulary, per dep below.** **app-fatal**: `DEP-GO-CHI`, `DEP-GO-WS` (no API surface without them); **capability-degrading**: `DEP-GO-PTY` (server serves; create/attach fail), `DEP-GO-UUID` (create fails), `DEP-XTERM` (terminal plane dead, page loads), `DEP-CODEMIRROR` (notes degrade); **fail-soft**: `DEP-XTERM-FIT`, `DEP-XTERM-WELINKS`. (Health/readiness keying: `/healthz` is process-level only — Observability `REQ-HEALTH` — so no dep gates a probe; the field is kept for the day one does.)
- **REQ-SUBST — see `DEP-SUBST-MAP`.** At merge-gate fidelity only the **PTY** is substituted (Quality's mock PTY spawn seam); all other libs run **real in every environment**. CodeMirror is mocked in Vitest *unit* tests only (`INV-NOTE-*` logic is CM-independent).
- **REQ-VENDOR-INTEGRITY — checksum-verified vendoring (owner decision).** Every vendored browser asset (xterm.js 5.5.0 with its stylesheet, @xterm/addon-fit 0.10.0, @xterm/addon-web-links 0.11.0, and the CodeMirror 6 bundle) has a sha256 entry in a committed checksum list, checked by `make verify-vendor`. The CodeMirror bundle's inputs are pinned to exact versions in the build: state 6.7.4 / view 6.43.11 / commands 6.11.0 / language 6.12.4 / lang-markdown 6.5.2 / one-dark 6.1.3 / search 6.7.2 / language-data 6.5.2, built with esbuild 0.28.2. No runtime exposure (assets reviewed at commit).
- **REQ-DEP-WATCH — frozen-maintenance watch items:** `DEP-GO-WS`, `DEP-GO-CHI` are effectively frozen. **Migration trigger: on any real CVE or breakage, migrate (`net/http` stdlib routing / an actively maintained WS lib)**; scanners (govulncheck, Trivy) are the standing watch.
- **REQ-FAILMODE — see failure modes below.** No runtime external call ⇒ almost no runtime degradation surface; failure modes are about build/vendor time and library-boundary errors.

## Open Questions

- None.

## Dependencies & Cross-references

- `DEP-*` licenses → Governance `POLICY-VENDOR-DECLARED` / `POLICY-OUTBOUND-LICENSE`.
- `DEP-SUBST-MAP` realized by Quality's mock PTY spawn seam / test-stage fidelity; Security `SEC-SCANNING` scans all deps.
- Consumed by: `COMPONENT-PTY-HOST` (`DEP-GO-PTY`), `COMPONENT-API-SERVER` (`DEP-GO-CHI`,`DEP-GO-WS`,`DEP-GO-UUID`), `COMPONENT-FRONTEND-TERMINAL` (`DEP-XTERM*`), `LIB-NOTE-EDITOR` (`DEP-CODEMIRROR`).
- Base images (`alpine:3.19`, `golang:1.26-alpine`) are Ops `DEPLOY-SPEC` infra; not owned as app deps, noted.

## Examples / Worked scenarios

*PTY substitution end-to-end:* CI runs the backend tests with the dev build tag → the test server builds the real chi router but injects the mock PTY spawn seam in place of the real PTY start → the WS echo round-trip test exercises real WS framing, the real handler and real scrollback, with only the OS PTY faked. Demonstrates `DEP-SUBST-MAP` (PTY real→fake, WS/chi real).
*Degradation:* the xterm web-links addon fails to load → the terminal still renders and accepts input (`DEP-XTERM-WELINKS` non-core; nothing depends on it, with no coded handling) → linkification lost, terminal works.

## Design Decisions

| Decision | Rationale |
|---|---|
| Vendor browser libs into git (no CDN at runtime) | Offline/self-host-friendly and same-origin (no third-party network at runtime, ties `SEC-THREAT-MODEL`). |
| Only the PTY is test-substituted | It's the single hostile OS dependency; every other lib is deterministic and hermetic enough to run real in CI. (`ADR` context: Security `SEC-EXEC-SCOPE`.) |
| No external service integrations | Product scope is a self-contained host tool; keeps `data-mapping` absent. |
| Checksum-verified, version-pinned vendoring | A vendored asset can't change silently between fetches or rebuilds. |

## Contracts

Dependency register (each: pin mechanism · license · role · criticality · auth · substitution). **Auth field rule: every dependency is an in-process library or vendored asset — `auth: n/a — no credential surface` uniformly** (no service tokens to handle; Security `SEC-SECRETS-NONE`).

- `DEP-GO-PTY` — `creack/pty v1.1.21`; Go module hash pin; MIT; terminal PTY spawn/resize (`COMPONENT-PTY-HOST`); **capability-degrading** (server serves; create/attach fail). Substituted at merge tier (mock PTY spawn seam); real elsewhere. Failure mode: spawn error → 500 + logged (`ERR-CREATE-FAILED`).
- `DEP-GO-CHI` — `go-chi/chi/v5 v5.1.0`; Go module hash pin; MIT; HTTP router plus request-logger/panic-recovery middleware (`COMPONENT-API-SERVER`); **app-fatal**. Real everywhere. Frozen-maintenance watch item with migration trigger (`REQ-DEP-WATCH`).
- `DEP-GO-UUID` — `google/uuid v1.6.0`; Go module hash pin; BSD-3; session IDs (`API-CREATE-SESSION`); capability-degrading (create fails).
- `DEP-GO-WS` — `gorilla/websocket v1.5.3`; Go module hash pin; BSD-2; WS upgrade/frames (`COMPONENT-API-SERVER`/`EVT-WS-*`); **app-fatal**. Real everywhere. Frozen-maintenance watch item with migration trigger.
- `DEP-XTERM` — `@xterm/xterm 5.5.0` and its stylesheet; vendored, version pinned in the build, unpkg download, checksum-verified (`REQ-VENDOR-INTEGRITY`); MIT; terminal emulator (`LIB-TERMINAL-ADAPTER`); capability-degrading (terminal plane; the page loads around it). A load failure is silent `[REVISIT]` — no visible error state on the session page, unlike the `PATTERN-ERROR` family. Real in all tiers (E2E exercises it for real).
- `DEP-XTERM-FIT` — `@xterm/addon-fit 0.10.0`; vendored, checksum-verified; MIT; auto-fit; **fail-soft** (mis-sized terminal, still usable).
- `DEP-XTERM-WELINKS` — `@xterm/addon-web-links 0.11.0`; vendored, checksum-verified; MIT; link detection; **fail-soft** (load failure degrades to plain text).
- `DEP-CODEMIRROR` — CodeMirror 6 bundle (state/view/commands/language/lang-markdown/one-dark/search/language-data; an esbuild IIFE exposing one browser global); built via `make vendor-codemirror`, inputs pinned to exact versions, checksum-verified (`REQ-VENDOR-INTEGRITY`); MIT; notes editor (`LIB-NOTE-EDITOR`); capability-degrading (notes tab). Unit-tier mock per `DEP-SUBST-MAP`.

Other:

- `DEP-SUBST-MAP` — merge-gate fidelity substitution table: **PTY (`DEP-GO-PTY`) → substituted by the mock PTY spawn seam** (Quality `test-stage-fidelity-mapping`); every other `DEP-*` **real** in merge and release. CodeMirror mocked in Vitest **unit** tests only. Own code always real (Part 10a substitution rule).

Failure modes / fallback:
- Build/vendor time: unpkg or the Node container build of CodeMirror unreachable → `make vendor-*` fails at authoring time, not runtime → no user-facing degradation; a changed asset fails `make verify-vendor`.
- Library-boundary errors handled inline (PTY write error closes WS; preset-persist error → 500) — no circuit-breaker concepts (no external services).

## Acceptance criteria

**Contract-grade self-assessment** (bar per external: contract + auth + failure modes + fallback + criticality + fidelity substitution + version pin):

- 8 `DEP-*` rows each carry all seven fields (auth uniformly `n/a — no credential surface`, stated rather than omitted; substitution = `DEP-SUBST-MAP`, the blessed "external *is* the substitute in every env" shape for the 7 never-faked libs, real-substitute axis for PTY only) ✓.
- Criticality in spec vocabulary (app-fatal / capability-degrading / fail-soft), with the health-probe keying note (no probe gates deps — stated) ✓.
- Failure surface honest: no runtime services ⇒ degradation is build/vendor time plus library-boundary rows ✓; "no app egress" cross-validated by Security (`SEC-THREAT-MODEL`; an owner-asserted negative, guarded by scanners).
- Dev tooling single-homed in Ops `TOOL-*` ✓.
- **Residuals:** none beyond the `[REVISIT]` on a silent `DEP-XTERM` load failure; watch items carry migration triggers, not debt; `Verified` = failure-handling tests green.
