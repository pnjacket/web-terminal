---
artifact: product-doc
role: concern
concern-id: governance-and-compliance
behavior: baseline
trigger: always
in-scope-subaspects: [license-ip-compliance, source-provenance]
current-rung: contract-grade
status: published
version: 0.3.0
---

# Governance & Compliance — web-terminal

> Licensing/IP, the vendored-source provenance register, and the (model-authored) source-provenance obligation. Not regulated; baseline stays minimal. Mostly not code-derivable — the compliance *posture* is interview-confirmed.

## Purpose & Scope

Web-terminal is an open-source (MIT) self-hosted tool with 8 third-party components declared in `NOTICE`. Governance here = (1) license/IP correctness for shipped+dev deps, and (2) the **source-provenance** record. `code_authorship: model-authored` means provenance is **undeclared-by-default** → a best-effort detection pass is owed (Part 8.1 / Part 11). Compliance-framework/consent/retention/data-handling sub-aspects are scoped out.

## Non-goals / Out-of-scope

All **absent** (no such subject — not regulated, single operator): `compliance-framework-mapping`, `audit-requirements`, `consent-management`, `records-retention-data-residency`, `data-handling-policy`. The sole data subject is the operator (no third-party personal data); there is nothing to govern under retention/consent/residency. The "policy per sensitive-field tag" criterion is **vacuously satisfied** — Domain classifies no sensitive fields (`SEC-PII-NONE`, `SEC-SECRETS-NONE`); stated here, no contract minted under the scoped-out key. **Frameworks named: none applicable** (no regime reaches a private, unauthenticated, self-hosted dev tool). **Audit needs noted: none** beyond the OS/container's own default logs — no accountability basis demands an audit trail (matches Observability's stdout-only posture).

## Requirements

- **REQ-OUTBOUND-LICENSE — `POLICY-OUTBOUND-LICENSE`.** The product's outbound license is **MIT** (`LICENSE`), applied to all first-party source, **permanently** (operator-confirmed: no relicensing intent). Vendored components remain under their own licenses with attribution via `NOTICE` — a compatible posture (all 8 are permissive: MIT/Apache-2.0/BSD; see Contracts).
- **REQ-PROVENANCE-REGISTER — `POLICY-SOURCE-PROVENANCE`.** Convention: every first-party unit copied/ported from external source carries `SOURCE: <origin> <license>`. **Determination (this pass): the register is EMPTY by fact** — none of the 19 Go files (1,853 LOC) / 11 JS + HTML first-party files (~2,021 LOC) show any adapted-external indicator (see `DETECTION-PASS-RUN`); zero non-trivial vendored/adapted/ported units exist to attest. The convention stands for **future** copies (a copy without `SOURCE:` is a defect). Closes the former retro-fit gap (retro-fit scope = zero).
- **REQ-DETECTION — `POLICY-DETECTION-PASS` / `DETECTION-PASS-RUN` (executed this pass, recorded):** best-effort undeclared-source detection over all first-party source — (1) attribution/copyright/license-text scan: **0 hits** outside `NOTICE`/vendor; (2) "adapted from/copied from" comment scan: **0 hits**; (3) manifest-consistency: `NOTICE` items 1–8 ↔ `go.mod` requires (4/4) ↔ `frontend/vendor/` (xterm, fit, web-links, CM bundle + css) — **consistent**; (4) whole-corpus verbatim matching against licensed codebases: **NOT performed (tool absent) — honest recorded residual: unattributed model regurgitation could still evade this pass; detection is best-effort by definition and this record is never read as "cleared" (Part 0.7)**. Register remains re-run-able; residual re-surface trigger: any future unit showing copy indicators or the tool becoming available.
- **REQ-VENDOR-DECLARED — `POLICY-VENDOR-DECLARED`.** Vendored browser libs and the CodeMirror bundle are declared with origin+license in `NOTICE` (items 1–8) and pinned (`DEP-*`). Attestation quality: the *declared* case is good; only un-attested first-party copies would slip.

## Open Questions

- None open. Relicensing → closed (MIT permanent, REQ-OUTBOUND-LICENSE). Undeclared-copy risk remains a standing limitation under `POLICY-DETECTION-PASS` (verbatim-matching corpus tool unavailable in this environment — recorded `[FUTURE-SCOPE]`, re-surface on tool availability), not an open question.

## Dependencies & Cross-references

- `POLICY-OUTBOUND-LICENSE` / `POLICY-SOURCE-PROVENANCE` / `POLICY-DETECTION-PASS` consume the `DEP-*` register (Integrations) and `Makefile` vendor provenance.
- gosec/lint exclusions (Security `SEC-SCANNING`) are technical, not IP, but are governance-relevant deviations recorded in Quality.
- Manifest trait `code_authorship: model-authored` scales everything here.

## Examples / Worked scenarios

*Declared case:* CodeMirror 6 bundle → built via `make vendor-codemirror` (docker node:20 + esbuild) → MIT → `NOTICE` item 4 + `frontend/vendor/codemirror.bundle.js`. Fully declared; a binding-map `DEP-CODEMIRROR` with its own-code realization (the wrapper that consumes `window.CM`). *Undeclared case (risk):* if a model-authored handler copied a GPL utility — no `SOURCE:` marker exists, so `POLICY-VENDOR-DECLARED` wouldn't catch it → `POLICY-DETECTION-PASS` is the compensating control — run this pass (`DETECTION-PASS-RUN`: 0 indicators, with its recorded residual that corpus-verbatim matching was unavailable).

## Design Decisions

| Decision | Rationale |
|---|---|
| MIT outbound; vendored deps by-own-license + NOTICE | Standard for permissive self-hosted OSS; keeps redistribution simple. |
| Provenance convention retained; retro-fit scope resolved to zero | Detection pass (this pass) found no adapted units; green-of-hand claim now *evidenced* (within the pass's stated limits) rather than assumed. |

## Contracts

- `POLICY-OUTBOUND-LICENSE` — product source licensed MIT; all 8 declared third-parties permissive → redistribution-compatible. `LICENSE`, `NOTICE`.
- `POLICY-SOURCE-PROVENANCE` — required in-code `SOURCE: <origin> <license>` attestation convention for adapted external source. **Register determination: empty** (zero non-trivial vendored/adapted units, per `DETECTION-PASS-RUN`); convention binds future copies; each declared dep license vs MIT stance = compatible (no defect among declared deps).
- `POLICY-DETECTION-PASS` / `DETECTION-PASS-RUN` — best-effort undeclared-source detection obligation + **execution record (this pass)**: 0 indicators, manifests consistent 8/8, **recorded residual: no corpus-verbatim matching available; unattributed regurgitation could evade; never "cleared."** Re-run triggers in REQ-DETECTION.
- `POLICY-VENDOR-DECLARED` — 8 vendored components declared (origin+license) in `NOTICE` and pinned: xterm 5.5.0 (MIT), xterm-addon-fit 0.10.0 (MIT), xterm-addon-web-links 0.11.0 (MIT), CodeMirror-6 bundle (MIT), creack/pty v1.1.21 (MIT), go-chi/chi v5.1.0 (MIT), google/uuid v1.6.0 (BSD-3), gorilla/websocket v1.5.3 (BSD-2). Ties to `DEP-*` (Integrations).

## Acceptance criteria

**Contract-grade self-assessment** (bar: policy per tag + obligations→controls mapped + audit + retention/residency + inbound license/IP cleared + first-party provenance attested, with model-authored detection run and residual recorded):

- Per-tag policy: no sensitive-field tags exist (Domain classification = absent-scope; `SEC-PII-NONE`/`SEC-SECRETS-NONE`), so the criterion is vacuously true — stated in Non-goals, nothing un-governed ✓.
- Framework/audit/retention/consent: absent with named bases (regime doesn't reach a private self-hosted single-operator tool; accountability policy = OS/container defaults) ✓ — obligations mapped to controls = empty map, stated.
- Inbound license/IP: 8/8 permissive, declared in `NOTICE`, cross-checked against `go.mod` + `frontend/vendor/` this pass ✓; outbound MIT permanent ✓.
- First-party provenance: register determined **empty** by executed `DETECTION-PASS-RUN`; incompatible-copy surface = zero among declared deps ✓; **detection run with its honest residual recorded** (no corpus matching; never "cleared"), re-run triggers attached ✓ — the bar's demand ("detection run where model-authored, residual recorded") is met, not papered.
- **Residuals:** the recorded detection residual is a permanent limitation (documented, not debt); `Verified` = controls evidenced at audit — n/a absent a regime.
