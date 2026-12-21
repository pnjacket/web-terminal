---
artifact: product-doc
role: concern
concern-id: governance-and-compliance
behavior: baseline
trigger: always
in-scope-subaspects: [license-ip-compliance, source-provenance]
current-rung: contract-grade
status: published
version: 0.4.0
---

# Governance & Compliance — web-terminal

> Licensing/IP, the vendored-source provenance register, and the (model-authored) source-provenance obligation. Not regulated; baseline stays minimal. Mostly not code-derivable — the compliance *posture* is an owner decision.

## Purpose & Scope

Web-terminal is an open-source (MIT) self-hosted tool with 8 third-party components declared in `NOTICE`. Governance here = (1) license/IP correctness for shipped and dev deps, and (2) the **source-provenance** record. `code_authorship: model-authored` means provenance is **undeclared by default**, so a best-effort detection pass is part of the obligation (Part 8.1 / Part 11). Compliance-framework, consent, retention and data-handling sub-aspects are scoped out.

## Non-goals / Out-of-scope

All **absent** (no such subject — not regulated, single operator): `compliance-framework-mapping`, `audit-requirements`, `consent-management`, `records-retention-data-residency`, `data-handling-policy`. The sole data subject is the operator (no third-party personal data); there is nothing to govern under retention/consent/residency. The "policy per sensitive-field tag" criterion is **vacuously satisfied** — Domain classifies no sensitive fields (`SEC-PII-NONE`, `SEC-SECRETS-NONE`); stated here, no contract minted under the scoped-out key. **Frameworks named: none applicable** (no regime reaches a private, unauthenticated, self-hosted dev tool). **Audit needs noted: none** beyond the OS/container's own default logs — no accountability basis demands an audit trail (matches Observability's stdout-only posture).

## Requirements

- **REQ-OUTBOUND-LICENSE — `POLICY-OUTBOUND-LICENSE`.** The product's outbound license is **MIT** (`LICENSE`), applied to all first-party source, **permanently** (owner decision: no relicensing intent). Vendored components remain under their own licenses with attribution via `NOTICE` — a compatible posture (all 8 are permissive: MIT/Apache-2.0/BSD; see Contracts).
- **REQ-PROVENANCE-REGISTER — `POLICY-SOURCE-PROVENANCE`.** Convention: every first-party unit copied or ported from external source carries `SOURCE: <origin> <license>`. **The register is empty by fact** — no first-party Go, JS or HTML source shows any adapted-external indicator (see `DETECTION-PASS-RUN`); no non-trivial vendored, adapted or ported unit exists to attest. The convention binds any **future** copy (a copy without `SOURCE:` is a defect).
- **REQ-DETECTION — `POLICY-DETECTION-PASS` / `DETECTION-PASS-RUN`:** best-effort undeclared-source detection over all first-party source — (1) attribution/copyright/license-text scan: **0 hits** outside `NOTICE` and the vendored assets; (2) "adapted from / copied from" comment scan: **0 hits**; (3) manifest consistency: `NOTICE` items 1–8 ↔ the Go module requirements (4/4) ↔ the vendored browser assets (xterm.js, its fit and web-links addons, the CodeMirror bundle and the xterm stylesheet) — **consistent**; (4) whole-corpus verbatim matching against licensed codebases: **not performed (no such tool available)** `[FUTURE-SCOPE]` — unattributed model regurgitation could evade the pass; detection is best-effort by definition and its result is never read as "cleared" (Part 0.7). The pass is re-runnable; re-run triggers: any unit showing copy indicators, or a corpus-matching tool becoming available.
- **REQ-VENDOR-DECLARED — `POLICY-VENDOR-DECLARED`.** Vendored browser libs and the CodeMirror bundle are declared with origin and license in `NOTICE` (items 1–8) and pinned (`DEP-*`). Attestation quality: the *declared* case is good; only un-attested first-party copies would slip.

## Open Questions

- None. Undeclared-copy risk is a standing limitation under `POLICY-DETECTION-PASS` (no verbatim-matching corpus tool available — `[FUTURE-SCOPE]`, re-surfaces when one is), not an open question.

## Dependencies & Cross-references

- `POLICY-OUTBOUND-LICENSE` / `POLICY-SOURCE-PROVENANCE` / `POLICY-DETECTION-PASS` consume the `DEP-*` register (Integrations) and the build's pinned vendor versions.
- gosec/lint exclusions (Security `SEC-SCANNING`) are technical, not IP, but are governance-relevant deviations recorded in Security (`SEC-GOSEC-EXCLUDES`).
- Manifest trait `code_authorship: model-authored` scales everything here.

## Examples / Worked scenarios

*Declared case:* CodeMirror 6 bundle → built via `make vendor-codemirror` (Node 20 container + esbuild) → MIT → `NOTICE` item 4 and the vendored bundle. Fully declared; `DEP-CODEMIRROR` with its own-code realization (the note-editor wrapper that consumes the bundle). *Undeclared case (risk):* if a model-authored handler copied a GPL utility — no `SOURCE:` marker exists, so `POLICY-VENDOR-DECLARED` wouldn't catch it → `POLICY-DETECTION-PASS` is the compensating control (`DETECTION-PASS-RUN`: 0 indicators, with its stated limit that corpus-verbatim matching is unavailable).

## Design Decisions

| Decision | Rationale |
|---|---|
| MIT outbound; vendored deps by own license + NOTICE | Standard for permissive self-hosted OSS; keeps redistribution simple. |
| Provenance convention kept, register empty | The detection pass finds no adapted units, so the clean state is evidenced (within the pass's stated limits) rather than assumed; the convention still guards future copies. |

## Contracts

- `POLICY-OUTBOUND-LICENSE` — product source licensed MIT; all 8 declared third parties permissive → redistribution-compatible. `LICENSE`, `NOTICE`.
- `POLICY-SOURCE-PROVENANCE` — required in-code `SOURCE: <origin> <license>` attestation convention for adapted external source. **Register: empty** (no non-trivial vendored or adapted units, per `DETECTION-PASS-RUN`); the convention binds future copies; each declared dep license vs the MIT stance = compatible (no defect among declared deps).
- `POLICY-DETECTION-PASS` / `DETECTION-PASS-RUN` — best-effort undeclared-source detection obligation and its result: 0 indicators, manifests consistent 8/8, **stated limit: no corpus-verbatim matching available; unattributed regurgitation could evade; never "cleared."** Re-run triggers in REQ-DETECTION.
- `POLICY-VENDOR-DECLARED` — 8 vendored components declared (origin and license) in `NOTICE` and pinned: @xterm/xterm 5.5.0 (MIT), @xterm/addon-fit 0.10.0 (MIT), @xterm/addon-web-links 0.11.0 (MIT), CodeMirror-6 bundle (MIT), creack/pty v1.1.21 (MIT), go-chi/chi v5.3.0 (MIT), google/uuid v1.6.0 (BSD-3), gorilla/websocket v1.5.3 (BSD-2). Ties to `DEP-*` (Integrations).

## Acceptance criteria

**Contract-grade self-assessment** (bar: policy per tag + obligations→controls mapped + audit + retention/residency + inbound license/IP cleared + first-party provenance attested, with model-authored detection run and residual recorded):

- Per-tag policy: no sensitive-field tags exist (Domain classification = absent-scope; `SEC-PII-NONE`/`SEC-SECRETS-NONE`), so the criterion is vacuously true — stated in Non-goals, nothing un-governed ✓.
- Framework/audit/retention/consent: absent with named bases (no regime reaches a private self-hosted single-operator tool; accountability policy = OS/container defaults) ✓ — obligations mapped to controls = empty map, stated.
- Inbound license/IP: 8/8 permissive, declared in `NOTICE`, consistent with the Go module requirements and the vendored browser assets ✓; outbound MIT permanent ✓.
- First-party provenance: register **empty** per `DETECTION-PASS-RUN`; incompatible-copy surface = zero among declared deps ✓; **detection limit stated** (no corpus matching; never "cleared"), re-run triggers attached ✓.
- **Residuals:** the detection limit is a permanent limitation (documented, not debt); `Verified` = controls evidenced at audit — n/a absent a regime.
