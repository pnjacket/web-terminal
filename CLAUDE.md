# CLAUDE.md — web-terminal

## Documentation standard (Dictum)

- The repo follows Dictum `v1.2.0` (commit `48040ba`), vendored under [`dictum/`](dictum/)
  from `https://github.com/pnjacket/dictum`.
- Resolve `STANDARD.md`, `concerns/11.x`, `templates/`, `GLOSSARY.md` and
  `failure-mode-catalog.md` under `dictum/`. The doc set is a separate folder, `docs/dictum/`.
- Never edit the vendored copy. An upgrade re-vendors a newer signed tag and runs the upgrade walk.
- Stamp the manifest's `authored_against` with `v1.2.0`.
- Skills, in `.claude/`: `doc-scaffold`, `doc-excavate`, `doc-levelup`, `doc-feature`,
  `doc-change-impact`, `report-failure-mode`.
- Agents, in `.claude/`: `doc-maturity-auditor`, `code-cartographer`, `drift-detector`,
  `implementation-planner`, `concern-specialist`.

## Doc set

- The doc set is [`docs/dictum/`](docs/dictum/): `docs/dictum/manifest.yaml` (authoritative), one
  concern doc per in-scope concern, and `docs/dictum/README.md` (derived index).
- Never name an artifact of the code in the doc set: no source file, class, symbol or line number.
- Design decisions, including stack, storage schema and provisioning, go in the doc set.
- Never record history in the doc set: no provenance, no dates of decisions, no "used to".
  Rationale gives the reason a decision stands. An ADR's status is `accepted`, `proposed` or
  `superseded`. The manifest's tombstones are the only history.
- Never name an issue or a pull request in the doc set or the binding map.
- Reference contracts by stable ID. Each contract is owned by exactly one concern doc.
- Subject markers (`[GAP] [ASSUMPTION] [REVISIT] [FUTURE-SCOPE]`) stay in published docs.
  Build markers (`<!-- BUILD: ... -->`) are stripped on publish.
- Never conflate doc maturity (rung) with implementation status.

## Tracking

- GitHub issues are the tracker. Every unit of work, a feature or a bug, is one issue.
- A feature's slices are a checklist in the issue's body, each named by a short title, with its
  build steps as lines nested under it. Slices carry no global number.
- Tick a line when its slice is built.
- A check that can't run yet is a checklist line that keeps the issue open.
- Commit messages and the pull request name the issue.
- The pull request carries the merge gate's run, with its link, as a comment.
- Keep no build record in the repository. Session notes stay out of pull requests. What others
  need goes in the issue, the pull request and the commit messages.

## Binding map (dbind)

- The binding map is `docs/dictum/bindings.yaml`. Read and write it only through `dbind`
  (`dictum-binder` `v1.0.0`), never by hand.
- Install: `uv tool install --python 3.11 "git+https://github.com/pnjacket/dictum-binder@v1.0.0"`.
- Run `dbind` from the repo root with `--file docs/dictum/bindings.yaml`: locator paths are
  repo-relative, so `--check-paths` only resolves from the root.
- To find a contract in code or docs, start with `dbind get <ID>`, before `grep` or any other
  search. If a contract that should be bound isn't, fix the binding.
- Every command prints one JSON envelope (`--human` for readable output) and exits 0 (clean or
  warnings), 1 (caller-fixable) or 2 (environment).
- Where `dbind` and the Dictum material differ, follow `dbind`.
- Mint semantic contract IDs (`CAP-ADD`, not `CAP-003`).
- When a skill or agent says to write the binding map, use `dbind` commands, not
  `dictum/templates/binding-map.template.md`.
- Before committing a change to the map, run `dbind validate && dbind format --check` (with the
  `--file` above).

## Branches

- `maintenance/*`: minor releases and bug fixes of a released major version.
- `release/*`: the base for the next major version. The default branch is the release branch in
  development.
- `main`: released state only. A release or maintenance branch reaches it by a pull request the
  operator merges.
- No direct push to `main`, `maintenance/*` or `release/*`. Changes arrive by pull request from
  a feature or bug branch.
- Ask which target branch a piece of work goes to if it isn't stated.
- One feature branch per feature, cut from the target branch. It holds the feature's doc changes.
- One branch per slice, cut from the feature branch and merged back into it.
- One pull request per feature, into the target branch.
- "Stack the pull requests" means GitHub's native stacked pull requests, made with the `gh stack`
  CLI extension (`github/gh-stack`). It never means separate pull requests opened against one
  another's branches. Each feature's branch is one layer of the stack, and the stack follows the
  target branch's merge requirements. Read `gh stack --help` before starting a stack.
- The agent merges a pull request into `release/*` or `maintenance/*` whose merge gate is green.
  On a red gate, stop and wait for the operator.

## Feature intake flow

Work starts from a GitHub issue. Read it first (`gh issue view <n> --comments`). If there is no
issue, create one before starting. The issue seeds the interview and never replaces it.

1. `doc-feature`.
   1. The interview is its sub-step.
2. Maturity audit (`doc-maturity-auditor`).
   - Clean: proceed.
   - Mechanical errors: fix and proceed.
   - Blocking: back to the interview (1.1).
3. `implementation-planner`. Start it only after the audit's findings are applied. Never run
   the auditor and the planner at the same time.
   - Clean: proceed.
   - Mechanical errors: fix and return to the audit (2).
   - Blocking: back to the interview (1.1).
4. Build the slice.
   1. Any blocking issue: wait for the operator's confirmation.
   2. If a doc has to change: re-plan (3) before the next slice.
5. Run the verification tests, new or changed ones only.
6. Loop back to 3 or 4, depending on 4.2.
7. Push and open a pull request, once, when the whole demonstrable slice is complete. Before a
   push, only the new or changed tests of step 5 must be green. There is no pre-merge gate.
   1. The merge gate starts by itself when the pull request opens. Each later head needs a
      manual trigger naming the pull request.
   2. Before opening the pull request, before starting a later run and before merging, check
      for a merge conflict with the target branch (`git fetch`, then
      `gh pr view <n> --json mergeable,mergeStateStatus`). Resolve a conflict first: merge the
      target branch into the feature branch, re-run the tests the merge touches, and push.
   3. Wait on the merge gate only for a head that merges cleanly. Cancel a run on a head that
      has fallen into conflict and start it again on the resolved head.
8. Close the issue.
   - With a pull request: its description carries `Closes #<n>`. If the pull request targets a
     branch other than the default one, close the issue after the merge with a comment linking
     the pull request (`gh issue close <n> --comment`).
   - With no code change: close it with a comment that says why and links any commit or pull
     request that holds the outcome.
   - Keep the issue open while its pull request is unmerged or its gate is red.

**Screenshot proof.** A feature that touches the UI carries screenshots of its entire flow, in
order, each with a caption. Take them in the first green run of its end-to-end tests. Attach
them to the pull request (`gh pr create --attach` or `gh pr comment --attach`). Do not commit them.

**Bugs.** A bug starts from an issue and closes it as step 8 states. Where the code disagrees
with the docs, skip steps 1 to 3: bug branch, new or changed tests, pull request with the merge
gate. Where the docs are wrong, follow the full flow from `doc-feature`.

**Nightly gate.** It runs by its schedule on every release and maintenance branch whose head has
had no nightly run. Do not start it by hand after a merge. A red run opens a bug.

**Demo.** Deploy the demo from the release branch after the feature's pull request is merged
there, with its data kept.
