---
artifact: product-doc
role: concern
concern-id: delivery-process
behavior: core
trigger: always
in-scope-subaspects: [branching-release-versioning, build-playbook-sequence, definition-of-done, verified-build-status-tracking, build-ready-gate-scope, vertical-slice-rule-slice-types, work-item-hierarchy-slice-level]
current-rung: contract-grade
status: published
version: 0.3.0
---

# Delivery Process — web-terminal

> How work is built, gated, released, and its `Verified` status recorded. The code proves the CI/release pipeline exists; the *method* (slices, DoD, hierarchy, plan) was authored forward in the DocLevelup passes and is concrete below.

## Purpose & Scope

Owns the merge/release gates (fidelity-staged per Part 10a), the branch→release→image flow, the Definition-of-Done, and the build-status (Verified) record. The doc set itself reached handoff through the reverse-authoring flow (Part 10f); this concern governs what happens *next* — climbing to build-ready and shipping features doc-first.

## Non-goals / Out-of-scope

- `external-tracker-binding` — **absent**: no issue tracker in use (no `docs/dictum/tracker-binding` declared); work tracked informally by the owner. If a tracker is adopted later, this re-enters as ordinary demand.
- **Multi-environment promotion / staging** — **absent**: dev + prod fidelity exist (Operations) but there is no promotion pipeline between them beyond "build a newer tag".

## Requirements

- **REQ-BRANCH** — trunk-based: `main` is the sole integration branch; all work (features, hotfixes, dependency bumps) lands on `main`, and versioned releases are cut by pushing `v*` tags. Operator-confirmed; matches `release.yml` (`on: push: tags: v*`) and observed history (tags `v0.0.1`–`v0.0.6`).
- **REQ-VERSIONING** — semver-shaped tags, **patch-only within `0.0.x`**: every release bumps the patch number. **Milestone rule (decided): `0.1`/`1.0` promotions are owner judgment calls with no defined criteria** — nothing automatic, nothing owed; the absence of a rule *is* the rule.
- **REQ-TAG-IMMUTABLE** — tags are never deleted, reused, or moved. A tag whose `release.yml` run fails (CI/CodeQL red, build error) simply never publishes: fix forward on `main`, cut a new patch tag.
- **REQ-NO-ROLLBACK** — **no formal rollback procedure** (operator-confirmed): a bad published image is remediated fix-forward at the next patch, not by redeploying a previous tag. Recorded as an accepted operational posture, not an oversight.
- **REQ-RELEASE** — pushing a `v*` tag runs `release.yml`: requires `ci` + `codeql` green → build multistage image → push to `ghcr.io/<owner>/web-terminal:<semver>`. Container runtime restart = manual `docker compose up -d`.
- **REQ-RELEASE-ROLE** — the owner is release approver, smoke runner, and recorder: the release gate (below) is exercised by the same person who tags.
- **REQ-MERGE-GATE** — the bar for code entering `main` = CI green (all Quality & Testing gates) at highest local fidelity with declared externals substituted per the fidelity map (PTY mock, jsdom). Own code always real. The `make test` tag mismatch is **fixed** (Quality `REQ-LOCAL-GATE` landed: `make test` now runs `-tags dev`); the documented local gate is the real one.
- **REQ-RELEASE-GATE** — real-infra validation per the release procedure (worked scenario below): run the built image under `docker compose`, exercise a real PTY session end-to-end; a pass is **recorded as a line in the `build-status.md` release ledger** (REQ-RELEASE-ROLE runs it). **Owner-ratified: the smoke is a manual release-day runbook — permanent, by decision, not pending automation.** The runbook text below *is* the contract; a release without a recorded smoke line is a process violation, never a silently skipped step.
- **REQ-DOD** — a change is Done when: coverage the change owes is added green (`bindings.yaml` updated), CI green, and — for a release slice — the release-gate smoke passes and is recorded. Operator-confirmed as worded.
- **REQ-VERIFIED** — build-status (which `CAP`/slice is Verified, at which fidelity) recorded in `docs/dictum/build-status.md`, alongside the per-release ledger. The green test suites are **candidate** evidence only, adjudicated by Delivery as slices land.
- **REQ-SLICE/RULE** — future work lands as **vertical slices** (a `CAP` realized through every layer it touches — API+manager+persistence+UI+test), never one layer at a time. Legitimate first-class slice kinds: **cross-cutting/infrastructure** (shared path, maps to several `CAP`) and **verification-only** (increment is proof over built surface). No `SLICE-###` ID web — slices are process artifacts referencing contract IDs. `build-ready-gate-scope`: a slice may only build against Contract-grade IDs.
- **REQ-PLAYBOOK** — build sequence rule (capability granularity): no `CAP` completes without its real-flow E2E; headless foundation slices may precede the first UI journey. **Baseline consequence discharged:** the E2E battery landed this pass (`frontend/e2e/`, 20 specs green vs the compose artifact) — the precondition for any `Verified` claim is now met for all three shipped `CAP`s; `Verified` itself still requires the ratified-manual release smoke (REQ-RELEASE-GATE). Fill order is owner-ordered in Quality (REQ-OVED-ORDER): cheap guard tests first, `E2E-STANDARD` Playwright battery **last** — as executed.
- **REQ-SLICE-PLAN (the backlog — concrete dependency order; slices have no IDs, rows below are numbered for reading only). Status: rows 1–7 ALL LANDED this pass** (proofs in `build-status.md`; residual backlog = empty). Originally sequenced:
  1. **Local-gate mirror** — Makefile `test` gains `-tags dev` (`REQ-LOCAL-GATE`; verification-only, unblocks honest local DoD). *(no deps)*
  2. **Cheap guards + defect fix** — `INV-RESIZE-POSITIVE-DIMS`/`INV-SPLIT-CLAMP-15-85`/`INV-WS-RECONNECT-POLICY` tests + `INV-SESSION-NAME-MAXLEN-64` + `INV-SESSION-NAME-TRIM` **backend guards + regressions (code defects)** + Performance budget-constant guards (verification-only + vertical-defect). *(after 1 for a trustworthy local gate)*
  3. **Read-failure fix family** — `PATTERN-ERROR` client leg (visible error, incl. `REQ-LANDING-ERROR` state) (vertical cross-cutting). *(after 2)*
  4. **Modal keyboard-inertness fix** — UX `REQ-MODAL-CONTRACT` defect (vertical; triggers a11y-row re-audit noted in `A11Y-SESSION`). *(after 2)*
  5. **Health + logging + vendor hygiene** — `/healthz` + compose `healthcheck` (mint `API-HEALTHZ` with the slice), compose `logging:` limits, `REQ-VENDOR-INTEGRITY` (checksums + CM pins), `SEC-STORE-PERM` 0600 assertion (cross-cutting infra; independent of 3/4 — may interleave).
  6. **Coverage batch** — `presets.js`/`session.js` units, `OUT-NOTES-EXPORT` shape, error-row integrations (verification-only). *(after 3/4 so code settles first)*
  7. **`E2E-STANDARD` battery** — Playwright desktop + mobile-viewport projects (verification-only; **unblocks all `Verified` claims** and `SUCCESS-*`). *(last, per owner ordering)*
  Feature backlog beyond these: **empty** — nothing queued; new work enters as demand → `doc-feature` → contract-grade → slice.
- **REQ-BUILD-READY (the gate scope, stated checkably)** — the set is build-ready when: **(a)** all 14 in-scope concerns ≥ contract-grade (met by this climb), **(b)** `doc-maturity-auditor` + `drift-detector` (bindings exist) pass clean, **(c)** the `REQ-SLICE-PLAN` above is the scope-of-now: slices 1–7 are *the* buildable scope; anything else requires a new contract first (build gate: no item builds against non-contract-grade IDs). Until (b) completes, **not build-ready** — README leads with this.

## Open Questions

- None open. (Release role → REQ-RELEASE-ROLE, closed: owner approves, runs, records. Rollback → REQ-NO-ROLLBACK, closed: fix-forward posture, no procedure.)

## Dependencies & Cross-references

- Consumes the Quality & Testing gates REQ-GATES and fidelity map REQ-FIDELITY.
- `ENV-DEV`/`ENV-PROD` fidelity (Operations) define merge-vs-release fidelity stages.
- Records `Verified` against `CAP-SESSION-MGMT`, `CAP-PRESET-MGMT`, `CAP-NOTES` (Product) once their slices' tests bind.

## Examples / Worked scenarios

*Release:* owner commits on `main`, cuts the next patch tag (REQ-VERSIONING) → ci+codeql gate → image built & pushed to ghcr → owner `docker compose pull && docker compose up -d` on the host → runs the smoke: open site, create a session, type a command, verify output; use a preset; write a note → records the pass line in the `build-status.md` release ledger. *Failed release:* gate red → nothing publishes; per REQ-TAG-IMMUTABLE the dead tag number is skipped, fix forward, re-tag.

## Design Decisions

| Decision | Rationale |
|---|---|
| Image-based release (ghcr + compose) | Reproducible artifact; the only reasonable deploy for a single self-hosted Go binary with system PTY deps. |
| CI+CodeQL gate release | Auto-blocks a known-vulnerable/broken build from publishing; cheap given the tooling already runs on PRs. |
| Fix-forward, no rollback, immutable tags | At single-owner/self-hosted scale, redoing the number beats redeploying the old artifact; keeps one artifact per version. Confirmed by operator. |

## Contracts

Build-status record + work-item hierarchy:

- `build-status` — the `Verified`/implementation-status ledger, `docs/dictum/build-status.md` (seeded this pass: all `CAP-*` = **unverified-baseline-built** — code exists and unit/CI are green, but no contract-graded, full-fidelity proof is recorded; reverse-authoring never asserts `Verified`). Owned and advanced by Delivery.
- `work-item-hierarchy` — **the in-repo record is the tracker** (standard default, concern spec 11.6: absent an external tracker, in-repo records are valid and *are* the tracker; operator direction: standard dictates). Declared **slice level = vertical slice** — a contract-ID-referencing unit realized by commit(s) to `main`; `docs/dictum/build-status.md` is the status ledger; the slice plan (once authored, see Acceptance) is the backlog. ID-carrying channel: slice prose references `CAP`/`API`/`INV` IDs directly; repo-wins by construction (there is no second system). No `SLICE-###` IDs. Owned by Delivery.

*(Process contracts above — slice rule, DoD, gates — are prose-shaped per Part 4's shape-adaptive Contracts rule; no spurious `SLICE-###` IDs minted. The register-form ID Delivery owns is `build-status`; the fidelity-map `ENV-*`/`CONFIG-*` are owned by Operations (referenced here, never owned).)*

## Acceptance criteria

**Contract-grade self-assessment** (bar: slice rule + full DoD + declared hierarchy/slice-level + build playbook + build-ready gate scope + Verified tracking, all concrete; tracker-binding n/a — absent key stated):

- Slice rule with both legitimate kinds named (cross-cutting, verification-only) + bijection/negative rule (no `SLICE-###` web) ✓; DoD two-gate with fidelity staging and the deferred-and-tracked rule (release smoke) ✓; merge-gate substitution half concrete (PTY mock/jsdom — externals exist, map referenced not restated) ✓.
- Hierarchy/slice-level declared (`work-item-hierarchy`: in-repo record = tracker; slice level = vertical slice) ✓.
- Playbook at capability granularity + **concrete dependency-ordered slice plan (REQ-SLICE-PLAN)** — an implementer can start at row 1 with zero process guesswork ✓.
- Build-ready gate scope stated as three checkable conditions (REQ-BUILD-READY), including the contract-grade-build-gate ✓.
- Verified tracking: `build-status` ledger method (per-CAP status + fidelity stage; release ledger; candidate-vs-Verified adjudication) ✓; branch/version/tag/rollback policy complete (milestone rule finalized) ✓.
- **Residuals:** slice rows 1–7 **landed this pass** — no owed work remains from the plan; release smoke is **ratified-manual** (no automation owed); `Verified` (reflexive) accrues only at recorded release smokes — next tag onward.
