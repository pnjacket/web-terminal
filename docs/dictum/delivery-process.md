---
artifact: product-doc
role: concern
concern-id: delivery-process
behavior: core
trigger: always
in-scope-subaspects: [branching-release-versioning, build-playbook-sequence, definition-of-done, verified-build-status-tracking, build-ready-gate-scope, vertical-slice-rule-slice-types, work-item-hierarchy-slice-level, external-tracker-binding]
current-rung: contract-grade
status: published
version: 0.4.0
---

# Delivery Process — web-terminal

> How work is tracked, built, gated, released, and its `Verified` status recorded.

## Purpose & Scope

Owns the branch → release → image flow, the merge and release gates (fidelity-staged per Part 10a), the Definition-of-Done, the work-item hierarchy and its GitHub Issues binding, and the `Verified` status of each capability. Quality & Testing owns the test suites and the gate contents; this concern owns when each gate applies and what passing it means.

## Non-goals / Out-of-scope

- **Multi-environment promotion / staging** — **absent**: the environments are `ENV-DEV`, `ENV-DEMO` and `ENV-PROD` (Operations); a release reaches production by deploying its tagged image, with no promotion pipeline between environments.

## Requirements

- **REQ-BRANCH** — four branch kinds, and no direct push to `main`, `release/*` or `maintenance/*`:
  - `release/vN` — the base for major version N while it is in development; the repository's default branch is the release branch in development.
  - `maintenance/vN` — minor and patch releases of a released major version N, cut from `main` at the `vN.0.0` tag when that version is released.
  - `main` — released state only. A release or maintenance branch reaches it by a pull request the operator merges.
  - Feature and bug branches — one per feature or bug, cut from its target branch (a `release/*` or `maintenance/*` branch); a feature's slices are branches cut from the feature branch and merged back into it. One pull request per feature or bug, into the target branch.
- **REQ-VERSIONING** — semver tags `vMAJOR.MINOR.PATCH`. A `release/vN` line ships as `vN.0.0`; its `maintenance/vN` line ships `vN.MINOR.PATCH`. Promotion to a new major version is the operator's call. Existing `v0.0.x` tags stay as they are (REQ-TAG-IMMUTABLE).
- **REQ-TAG** — a tag is cut on `main`, after the operator merges the release or maintenance branch into it; never on a release, maintenance, feature or bug branch.
- **REQ-TAG-IMMUTABLE** — git tags are never deleted, reused or moved (the floating image tags of REQ-RELEASE are moving aliases by design). A tag whose release run fails (gate red, build error) never publishes: fix forward on the release line, merge to `main` again, cut the next tag.
- **REQ-NO-ROLLBACK** — no rollback procedure: a bad published image is remediated fix-forward at the next tag, not by redeploying an earlier one. An accepted operational posture at single-owner, self-hosted scale.
- **REQ-RELEASE** — pushing a `v*` tag runs the release pipeline: it requires the merge-gate suites and CodeQL green on the tagged commit, builds the multistage image, and pushes it to `ghcr.io/<owner>/web-terminal` tagged `<major>.<minor>.<patch>` (the release's provenance artifact) and the floating `<major>.<minor>` and `<major>`. The production host deploys the tag by a local build (Operations `REQ-DEPLOY`, `RUNBOOK-UPGRADE`).
- **REQ-RELEASE-ROLE** — the operator approves the release (merges into `main`), tags it, runs the release smoke and records it.
- **REQ-MERGE-GATE** — the bar for a pull request into `release/*` or `maintenance/*`: Quality's `REQ-GATES` green with CodeQL, at merge fidelity (externals substituted per Quality `REQ-FIDELITY`; own code always real). The gate runs when the pull request opens and again on every push to it; a run on a head in conflict with its target is cancelled, and the push that resolves the conflict starts the next run. The pull request carries the gate run's link as a comment. The agent merges a pull request whose gate is green, with a merge commit; on a red gate it stops for the operator. New and changed end-to-end specs are run green against the compose-built image before the pull request opens (Quality `REQ-E2E`).
- **REQ-NIGHTLY** — Quality's `REQ-NIGHTLY-GATE` runs on every `release/*` and `maintenance/*` head that has had no nightly run. It is never started by hand because a merge happened; a red run opens a bug (the gate opens it), which enters the flow below as a bug.
- **REQ-RELEASE-GATE** — real-infra validation at release fidelity: the operator deploys the tag on the production host (`RUNBOOK-UPGRADE`) and walks the release smoke (worked scenario below). The result — pass or fail, runner, and what was exercised — is written into the tag's GitHub release notes. The smoke is a manual runbook, permanent by decision.
- **REQ-VERIFIED** — a capability is `Verified` at a version when its real-flow E2E rows are green and that version's release smoke passed. After a passing smoke, the operator's next doc pull request into the active release line updates the build status (Contracts); it reaches `main` with the next release. Green suites alone are candidate evidence, never a `Verified` claim.
- **REQ-DOD** — a change is Done when the coverage it owes is added green and bound in the binding map, its new and changed end-to-end specs are green against the compose-built image, the merge gate is green, and the pull request is merged into its target branch. A release is Done when its smoke passes and is recorded (REQ-RELEASE-GATE).
- **REQ-SLICE/RULE** — work lands as **vertical slices** (a `CAP` realized through every layer it touches — API, manager, persistence, UI, test), never one layer at a time. Two further slice kinds are first-class: **cross-cutting/infrastructure** (a shared path serving several `CAP`) and **verification-only** (the increment is proof over built surface). Slices carry no IDs.
- **REQ-PLAYBOOK** — no `CAP` completes without its real-flow E2E; headless foundation slices may precede the first UI journey.
- **REQ-INTAKE** — every unit of work, feature or bug, is one GitHub issue. A feature runs: `doc-feature` (with its interview) → maturity audit → `implementation-planner` (after the audit's findings are applied; never alongside it) → slices, each built, verified and merged into the feature branch → one pull request into the target branch. A blocking finding at the audit or the planner returns to the interview. A doc change found while building a slice re-plans before the next slice. A bug where the code disagrees with the docs skips the doc steps (bug branch, new or changed tests, pull request); a bug where the docs are wrong takes the full feature flow. The issue closes with its pull request (`Closes` on the default branch; otherwise by a comment linking the merged pull request), or with a comment saying why when no code changes.
- **REQ-SCREENSHOT-PROOF** — a pull request that changes the UI carries screenshots of its whole flow, in order, each captioned, taken in the first green run of its end-to-end specs and attached to the pull request; they are not committed.
- **REQ-DEMO** — after a feature's pull request merges into the release branch, the operator's demo (`ENV-DEMO`, Operations) is redeployed from that branch's head with its data kept.
- **REQ-BUILD-READY** — the set is build-ready for a piece of work when: **(a)** every in-scope concern is at contract-grade; **(b)** the maturity audit and the drift check (binding map present) pass clean; **(c)** every slice of the work's issue references contract IDs at contract-grade (the build gate: nothing is built against an ID below contract-grade).

## Open Questions

- None open.

## Dependencies & Cross-references

- Consumes Quality & Testing `REQ-GATES`, `REQ-NIGHTLY-GATE`, `REQ-FIDELITY` and `REQ-E2E`.
- `ENV-DEV`, `ENV-DEMO` and `ENV-PROD` (Operations) are the merge, demo and release fidelity stages.
- Records `Verified` against `CAP-SESSION-MGMT`, `CAP-PRESET-MGMT`, `CAP-NOTES` and `CAP-APP-HOSTING` (Product).

## Examples / Worked scenarios

*Feature:* an issue asks for a change → `doc-feature` interviews the operator and authors the delta; the audit is clean; the planner orders three slices, each naming its contract IDs in the issue's checklist → each slice branch is built with its tests, merged into the feature branch, and ticked → the feature's pull request into `release/v1` opens, its gate runs green, the gate link is commented, the agent merges it → the issue closes → the demo is redeployed from `release/v1`.

*Release:* the operator opens a pull request from `release/v1` into `main` and merges it → tags `v1.0.0` on `main` → the release pipeline gates and publishes the image → the operator deploys the tag on the production host (`RUNBOOK-UPGRADE`), then walks the smoke: open the site, create a session, type a command and see its output, rename it, use a preset, write and export a note → writes the result into the `v1.0.0` release notes → cuts `maintenance/v1` from the tag → updates the build status through a doc pull request into the active release line. *Failed release:* the gate goes red → nothing publishes; the tag number is skipped, the fix goes forward on the release line, and the next tag is cut.

## Design Decisions

| Decision | Rationale |
|---|---|
| Release and maintenance branches, `main` holds released state | Development of the next major version never blocks fixes to the released one, and `main` always matches a published image. |
| Tagged release, built locally on the host | The tag fixes the source; a local compose build needs no registry access on the host. The published image records exactly what the gate passed. |
| Merge gate plus CodeQL gate the release | A known-vulnerable or broken build cannot publish; the same suites already run on every pull request. |
| Fix-forward, no rollback, immutable tags | At single-owner, self-hosted scale the next tag is cheaper than redeploying an old artifact, and each version keeps exactly one artifact. |
| Smoke results in release notes, `Verified` state in the doc set | The doc set holds current state only; per-release results belong to the release they describe. |
| GitHub Issues mirror the repo | Demand and defects arrive where the operator works; contracts and `Verified` stay owned by the repo, so a tracker edit can never redefine a contract. |

## Contracts

Delivery's contracts are prose-shaped records (Part 4's shape-adaptive Contracts rule); they carry names, not contract IDs.

- **Build status** — the `Verified` status of each capability, current state only:

  | Capability | Built | Verified at |
  |---|:---:|---|
  | `CAP-SESSION-MGMT` | ✅ | — |
  | `CAP-PRESET-MGMT` | ✅ | — |
  | `CAP-NOTES` | ✅ | — |
  | `CAP-APP-HOSTING` | ✅ | — |

  Each built capability's real-flow E2E rows are green (Quality `REQ-E2E`); none has a recorded release smoke yet, so none is `Verified`. A cell holds the version whose smoke verified it. A defect adjudicated as a code defect clears the capability's cell until its regression case is green at a released version.
- **Work-item hierarchy** — slice level = the vertical slice (REQ-SLICE/RULE). A GitHub issue is the work item (one per feature or bug); a feature's slices are a checklist in the issue body, each named by a short title with its build steps nested under it, ticked when built. A check that cannot run yet is a checklist line that keeps the issue open. No `SLICE-###` IDs.
- **Tracker binding** — GitHub Issues is the external tracker, a downstream mirror of the repo:
  - **ID-carrying channel:** each slice line in a feature issue names the contract IDs it realizes; a bug issue names the contract it disagrees with. The issue references contracts and never restates them.
  - **Projection:** repo → tracker only. The doc set and the build status decide what an issue's slices and status say.
  - **Reconciliation:** repo wins; an issue edit that disagrees with the doc set is a convenience, not a source.
  - **Item roles:** *demand* (a feature request; ingested through `doc-feature`), *triage* (a reported bug not yet reproduced; no repo write), *execution* (an issue whose slices reference contract-grade IDs).
  - **Gates:** *build* — no slice is built until it references a contract-grade ID; *write* — a reported bug earns its first repo write only once reproduced and adjudicated (a code defect leaves the contract untouched and clears its capability's `Verified`).
  - **Boundary:** the doc set and the binding map never store an issue or pull-request number or link; the contract ID is the only join. Commit messages and pull requests name their issue.

*(`ENV-*` is owned by Operations and referenced here.)*

## Acceptance criteria

**Contract-grade self-assessment** (bar: slice rule + full DoD + declared hierarchy/slice level + build playbook + build-ready gate scope + Verified tracking, all concrete; with an external tracker, the tracker-binding declaration — channel, roles, gates):

- Slice rule with both further kinds named (cross-cutting, verification-only) and the no-`SLICE-###` rule ✓; DoD with merge- and release-fidelity stages ✓.
- Hierarchy and slice level declared (Contracts) ✓; tracker binding declared with channel, projection, reconciliation, three roles and two gates (Contracts) ✓.
- Playbook at capability granularity (REQ-PLAYBOOK) and the intake flow (REQ-INTAKE) ✓.
- Build-ready gate scope as three checkable conditions (REQ-BUILD-READY) ✓.
- Verified tracking: build status as current state with its update rule (REQ-VERIFIED) ✓; branch, version, tag and rollback policy complete ✓.
- **Residuals:** none.
