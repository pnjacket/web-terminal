---
artifact: product-doc
role: concern
concern-id: operations-and-infrastructure
behavior: module
trigger: deployed_service
in-scope-subaspects: [environments-fidelity-map, per-component-deployment-spec, runtime-configuration, network-ingress-edge, runbooks]
current-rung: contract-grade
status: published
version: 0.3.0
---

# Operations & Infrastructure — web-terminal

> Three environments, the single-container deployment, runtime config, ingress delegation, and runbooks. Triggered by `deployed_service`.

## Purpose & Scope

One deployable — the Go binary in an Alpine container, built by the image build and run by the compose file, published to ghcr (Delivery). Runtime config is two env vars; persistence is one named volume; ingress/TLS are delegated to the operator's reverse proxy. This concern owns the fidelity map (`ENV-*`) that gates Quality and Delivery, the deployment spec, and `CONFIG-*`.

## Non-goals / Out-of-scope

- `provisioning-iac` — **absent**: hosts provisioned manually by the operator (trait fact), no Terraform/Ansible.
- `capacity-scaling` — **absent**: single-user, no capacity subject.
- `backups-disaster-recovery` — **deferred** (owner decision): the `presets_data` volume has **no formal backup policy**; data is trivially re-creatable (presets) / disposable (notes are browser-local). Re-entry note: *the day presets become load-bearing curated state, a volume snapshot/backup cadence re-enters this concern.* Restore = `docker compose down && re-up` rebuilds an empty container + re-copy presets if the volume is lost. Recovery procedure: `RUNBOOK-VOLUME-LOSS` (Contracts below); cadence formalization stays `[FUTURE-SCOPE]` per the re-entry note.

## Requirements

- **REQ-ENV — see Contracts `ENV-DEV`, `ENV-DEMO`, `ENV-PROD`.** The three environments: `ENV-DEV` is the merge-gate stage, `ENV-DEMO` the operator's demo after each feature merge, `ENV-PROD` the release stage. Quality's merge gate and Delivery's release gate key on their fidelity maps.
- **REQ-DEPLOY — `DEPLOY-SPEC`.** **Canonical deploy mode (decided): local build from a git tag** — `git checkout <tag> && docker compose up -d --build`. `docker compose` builds/runs `web-terminal` (alpine:3.19 + bash/openssh-client/ca-certificates), 1 service, `EXPOSE 8080`, `restart: unless-stopped`, volume `presets_data:/data`. ghcr publish is a delivery-provenance artifact (Delivery `REQ-RELEASE`), **not** the deploy path.
- **REQ-CONTAINER-USER —** container runs as **root** by accepted decision (no non-root user configured): operator's exec'd shell needs simple perms (volume, PTY); blast radius already contracted at `SEC-EXEC-SCOPE` under the trusted-network model. Flip condition: exposure/multi-tenancy ⇒ non-root becomes mandatory. Not owed work.
- **REQ-CONFIG — `CONFIG-PORT`, `CONFIG-PRESET-FILE`.** Exactly two runtime env vars, each read from the environment with a compiled-in default. No env file, no config file; everything else compiled-in.
- **REQ-INGRESS — `INGRESS-EDGE`.** TLS + hostname + any network authentication are **delegated to the operator's reverse proxy / mesh** (Tailscale/Caddy/nginx); the container serves plaintext HTTP:8080 and is **not** to be exposed beyond a trusted network (Security `SEC-TRUST-BOUNDARY`, `SEC-WS-ORIGIN`). **Decided: prose-policy guard only** (MUST-NOT + operator-facing warning) — in-app enforcement is impossible and startup-heuristic warnings are rejected as noise; operator assumes the publish risk.
- **REQ-PLATFORM — Linux-only is the host contract** (dev/CI/demo/prod all linux; `absent` trait: no macOS/Windows host portability subject). Browser-runtime fidelity recorded in the ENV map (Playwright bundled chromium = proxy for the operator's real browser at the test tier).
- **REQ-SECRETS-ENV —** no secret env vars exist (Security `SEC-SECRETS-NONE`); confirms `PORT`/`PRESET_FILE` are the whole runtime config surface (the E2E harness's `E2E_BASE_URL`, Quality `REQ-E2E`, configures the test runner, not the product).
- **REQ-RUNBOOKS — see runbook register.**
- **FIDELITY — `ENV-DEV`/`ENV-DEMO`/`ENV-PROD` matrices in Contracts.** The PTY (host `/dev/ptmx`) is the sole product external; substituted only at the merge tier; E2E, demo and run tiers real. Platform column per `REQ-PLATFORM`.

## Open Questions

- None.

## Dependencies & Cross-references

- `ENV-*` gate Quality `test-stage-fidelity-mapping` and Delivery merge/release gates; `ENV-DEMO` is the target of Delivery `REQ-DEMO`.
- `CONFIG-PRESET-FILE` drives `COMPONENT-PRESET-MGR` (Architecture) and `INV-PRESETS-*` (Domain).
- `INGRESS-EDGE` bounds Security `SEC-TRUST-BOUNDARY` / `SEC-WS-ORIGIN`.
- Release image provenance → Delivery `REQ-RELEASE`, Integrations `DEP-*` (base images).

## Examples / Worked scenarios

*First deploy:* `docker compose up -d` → image builds → container up on :8080, empty `presets_data` volume → operator's reverse proxy fronts `https://term.example` → `GET /` serves index; `GET /api/presets` returns `{presets:[],recentlyUsed:[]}` (`INV-PRESETS-MISSING-FILE-OK`).
*Config change:* bump `PRESET_FILE` → restart container; store re-read from the new path.
*Demo redeploy:* a feature's pull request merges into the release branch → operator checks out its head, `docker compose up -d --build` → presets survive on `presets_data`; open sessions end.

## Design Decisions

| Decision | Rationale |
|---|---|
| Single compose service, no orchestrator | Personal self-host; compose is the right weight (owner decision). |
| Config = 2 env vars only (no config file) | The app has almost nothing to configure; env is idiomatic for containers. |
| TLS/ingress delegated to proxy | Keeps the app dependency-free; standard self-host pattern. |

## Contracts

- `ENV-DEV` — `make run` ⇒ backend built with the `dev` build tag, serving statics live from the frontend source tree, `PRESET_FILE` pointed at the git-tracked seed store (mutates on dev runs — Domain `[REVISIT]`). Frontend edits show on reload; backend needs re-run. **Fidelity matrix — unit/merge tier:** PTY = substitute (the mock PTY spawn seam); FS = real temp dirs or an in-memory filesystem; browser DOM = jsdom substitute; network = in-process HTTP test server. **auth:** `n/a — no auth surface exists`. Platform: linux.
- `ENV-DEMO` — the operator's demo: the compose stack on the operator's host (port 8080), built from the head of the release branch in development and redeployed after each feature's pull request merges into that branch (Delivery `REQ-DEMO`), with `docker compose up -d --build`. Production-shaped: built binary with embedded statics, `PRESET_FILE=/data/presets.json` on the `presets_data` volume, which is kept across redeploys. Live sessions end on each redeploy (sessions are in memory — Domain). **Fidelity matrix — demo tier:** nothing substituted: PTY real (kernel ptmx); FS real (volume); browser = real (the operator's browser); network = real container port. **auth:** `n/a — no auth surface exists`. Platform: linux (alpine:3.19). Built like `ENV-PROD`; it differs in its source (a release-branch head, not a tag), its audience (the operator) and its browser (the operator's own, where `ENV-PROD`'s E2E tier uses the bundled headless chromium).
- `ENV-PROD` — built binary with embedded statics (the frontend is copied into the binary's asset tree at image build), Alpine runtime, `PRESET_FILE=/data/presets.json` on volume `presets_data`, `PORT` via compose env, `restart: unless-stopped`, root-in-container (REQ-CONTAINER-USER), built from git tag (REQ-DEPLOY). **Fidelity matrix — E2E/run tier (binding per spec):** PTY real (kernel ptmx); FS real (volume); browser = **bundled headless chromium (harness proxy for the operator's branded browser — recorded fidelity fact)**; network = real container ports behind operator proxy. **auth:** `n/a — no auth surface exists`. Platform: linux (alpine:3.19).
- `DEPLOY-SPEC` — single deploy unit = the Go binary (`COMPONENT-API-SERVER` + embedded `COMPONENT-STATIC-HOST`/`COMPONENT-SESSION-MGR`/`COMPONENT-PRESET-MGR`/`COMPONENT-PTY-HOST`; frontend `COMPONENT-FRONTEND-*` compiled into the served statics), `docker compose up -d --build` from a checked-out tag; `EXPOSE 8080` (host-wide bind per `SEC-BIND-HOST`); named volume `presets_data:/data`; base alpine:3.19 + bash/openssh-client/ca-certificates; multistage `golang:1.26-alpine` → runtime; **user: root (decided, REQ-CONTAINER-USER)**; scaling: 1 (no scale subject — `capacity-scaling` absent). Session affinity: **not required — single instance, in-process fan-out** (single-node state; spec's "say so" row stated here). Reproducibility: the compose file and the image build are the provisioning artifact (`provisioning-iac` beyond them absent by trait).
- `CONFIG-PORT` — name `PORT`, string, default `"8080"`; drives the HTTP server's listen address (`:PORT`). Units: TCP port.
- `CONFIG-PRESET-FILE` — name `PRESET_FILE`, path, default `/data/presets.json`; drives the preset manager's load/save target and seed path.
- `INGRESS-EDGE` — contract: container serves plaintext HTTP on `CONFIG-PORT`; **TLS/hostname/network-auth delegated to operator reverse proxy; MUST NOT be exposed beyond trusted network** (bounds `SEC-TRUST-BOUNDARY`).
- `RUNBOOK-START-STOP` — `docker compose up -d` / `down`; logs `docker compose logs -f web-terminal`. **Canonical runbooks** (deploy/start, stop, upgrade, reset, recovery = this set).
- `RUNBOOK-RESET-PRESETS` — stop, delete `presets_data` volume, up → empty store (`INV-PRESETS-MISSING-FILE-OK`).
- `RUNBOOK-UPGRADE` — `git checkout <tag> && docker compose up -d --build` (local-build canonical, REQ-DEPLOY) → run the release smoke (Delivery `REQ-RELEASE-GATE`, manual runbook) → write the result into the tag's GitHub release notes. Fix-forward: a bad release is remediated at the next tag, never by redeploying an earlier one (Delivery `REQ-NO-ROLLBACK`).
- `RUNBOOK-VOLUME-LOSS` — **single-store consistent set:** all durable state = `/data/presets.json` inside `presets_data`. Backup: `docker run --rm -v <project>_presets_data:/d -v "$PWD":/out alpine cp /d/presets.json /out/` (or host path if compose project known). Restore/migrate host: copy file into the volume the same way *before* first up, or drop at `PRESET_FILE` path. Loss = empty store, product self-heals (`INV-PRESETS-MISSING-FILE-OK`); notes unaffected (browser-local). Backup cadence stays `[FUTURE-SCOPE]` per the Non-goals re-entry note.

Dev-toolchain register (`TOOL-*` — build/test-time only, not runtime `DEP-*`; Quality consumes them):

- `TOOL-GO` — Go **1.26**, pinned consistently across the module's language version, CI and the image build base (`golang:1.26-alpine`). Version 1.26 is the contract.
- `TOOL-NODE` — Node **20**, pinned in CI and in the vendor-bundle build container (`node:20-alpine`). `[REVISIT]` local tooling carries no Node pin (the frontend declares no engine range), so a local Node can drift; no gate owed.
- `TOOL-VITEST` — Vitest **5**, the unit test runner; major version pinned in the frontend dev dependencies, exact version fixed by the lockfile, shared by CI and local runs.
- `TOOL-PLAYWRIGHT` — Playwright **1.63**, **pinned with the E2E battery**: floor pinned in the frontend dev dependencies, exact version fixed by the lockfile; browser build = the chromium headless shell that Playwright version resolves (browser proxy-fidelity fact recorded in `ENV-PROD`).

## Acceptance criteria

**Contract-grade self-assessment** (bar: `ENV-###` + fidelity maps + per-component deployment spec + runtime config + reproducible provisioning + key runbooks; a deployable/recoverable operator needs no guessing):

- Fidelity maps `ENV-DEV`/`ENV-DEMO`/`ENV-PROD`: per-dependency real/substitute **per tier** (E2E fidelity binds — stated), checkable `auth: n/a — no auth surface exists` field present on all three ✓, platform + browser-runtime proxy facts recorded ✓ (spec's "never simply absent" rule met).
- Deployment spec joins Architecture components to the single deploy unit incl. user, scaling `n/a` row, and the affinity "not required — in-process fan-out" statement ✓.
- Runtime config: `CONFIG-PORT`/`CONFIG-PRESET-FILE` (behavior-shaping keys) + `REQ-SECRETS-ENV` negative ✓.
- Provisioning: the compose file and the image build = reproducible artifact; manual-hosts `absent` trait recorded ✓.
- Runbooks: start/stop, reset, upgrade (canonical local-build), **volume-loss (consistent-set single store)** ✓; backup cadence remains `deferred` with re-entry note (single-store rule satisfied — one store *is* the consistent set).
- Ingress/edge: delegation + prose-policy decision + host-bind fact recorded (§REQ-INGRESS, cross-ref `SEC-BIND-HOST`) ✓.
- **Residuals:** none.
