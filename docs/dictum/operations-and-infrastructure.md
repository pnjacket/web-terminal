---
artifact: product-doc
role: concern
concern-id: operations-and-infrastructure
behavior: module
trigger: deployed_service
in-scope-subaspects: [environments-fidelity-map, per-component-deployment-spec, runtime-configuration, network-ingress-edge, runbooks]
current-rung: contract-grade
status: published
version: 0.2.0
---

# Operations & Infrastructure — web-terminal

> Two environments, the single-container deployment, runtime config, ingress delegation, and runbooks. Highly code-recoverable; deployment *reality* interview-confirmed. Triggered by `deployed_service`.

## Purpose & Scope

One deployable — the Go binary in an Alpine container (`Dockerfile`, `docker-compose.yml`) published to ghcr (Delivery). Runtime config is two env vars; persistence is one named volume; ingress/TLS are delegated to the operator's reverse proxy. This concern owns the fidelity map (`ENV-*`) that gates Quality and Delivery, the deployment spec, and `CONFIG-*`.

## Non-goals / Out-of-scope

- `provisioning-iac` — **absent**: hosts provisioned manually by the operator (trait fact), no Terraform/Ansible.
- `capacity-scaling` — **absent**: single-user, no capacity subject.
- `backups-disaster-recovery` — **deferred** (interview-confirmed): the `presets_data` volume has **no formal backup policy**; data is trivially re-creatable (presets) / disposable (notes are browser-local). Re-entry note: *the day presets become load-bearing curated state, a volume snapshot/backup cadence re-enters this concern.* Restore story today = `docker compose down && re-up` rebuilds an empty container + re-copy presets if the volume is lost. Recovery procedure: documented as `RUNBOOK-VOLUME-LOSS` (Contracts below); cadence formalization stays `[FUTURE-SCOPE]` per the re-entry note.

## Requirements

- **REQ-ENV — see Contracts `ENV-DEV`, `ENV-PROD`.** The two build-tag-driven environments; the fidelity map both Quality's merge gate and Delivery's release gate key on.
- **REQ-DEPLOY — `DEPLOY-SPEC`.** **Canonical deploy mode (decided): local build from a git tag** — `git checkout v0.0.x && docker compose up -d --build`. `docker compose` builds/runs `web-terminal` (alpine:3.19 + bash/openssh-client/ca-certificates), 1 service, `EXPOSE 8080`, `restart: unless-stopped`, volume `presets_data:/data`. ghcr publish remains a delivery-provenance artifact (Delivery `REQ-RELEASE`), **not** the deploy path — closes the former image-pin seam as decided.
- **REQ-CONTAINER-USER —** container runs as **root** by accepted decision (no `USER` directive): operator's exec'd shell needs simple perms (volume, PTY); blast radius already contracted at `SEC-EXEC-SCOPE` under the trusted-network model. Flip condition: exposure/multi-tenancy ⇒ non-root becomes mandatory. Not owed work.
- **REQ-CONFIG — `CONFIG-PORT`, `CONFIG-PRESET-FILE`.** Exactly two runtime env vars, both `DEFAULT <- os.Getenv` (`main.go`). No `.env`, no config file; everything else compiled-in.
- **REQ-INGRESS — `INGRESS-EDGE`.** TLS + hostname + any network authentication are **delegated to the operator's reverse proxy / mesh** (Tailscale/Caddy/nginx); the container serves plaintext HTTP:8080 and is **not** to be exposed beyond a trusted network (Security `SEC-TRUST-BOUNDARY`, `SEC-WS-ORIGIN`). **Decided: prose-policy guard only** (MUST-NOT + README warning) — in-app enforcement is impossible and startup-heuristic warnings rejected as noise; operator assumes the publish risk.
- **REQ-PLATFORM — Linux-only is the host contract** (dev/CI/prod all linux; `absent` trait: no macOS/Windows host portability subject). Browser-runtime fidelity recorded in the ENV map (Playwright bundled chromium = proxy for the operator's real browser at the test tier).
- **REQ-SECRETS-ENV —** no secret env vars exist (Security `SEC-SECRETS-NONE`); confirms `PORT`/`PRESET_FILE` are the whole config surface.
- **REQ-RUNBOOKS — see runbook register.**
- **FIDELITY — `ENV-DEV`/`ENV-PROD` matrices in Contracts.** The PTY (host `/dev/ptmx`) is the sole product external; substituted only at the merge tier; E2E/run tiers real. Platform column per `REQ-PLATFORM`.

## Open Questions

- None. Volume-loss procedure → `RUNBOOK-VOLUME-LOSS` (authored this pass); image-pin seam → decided (REQ-DEPLOY); ingress guard → decided (prose); log rotation → owned by Observability (compose `logging:` limits landed there), not an Ops question.

## Dependencies & Cross-references

- `ENV-*` gate Quality `test-stage-fidelity-mapping` and Delivery merge/release gates.
- `CONFIG-PRESET-FILE` drives `preset.Manager` (Architecture) and `INV-PRESETS-*` (Domain).
- `INGRESS-EDGE` bounds Security `SEC-TRUST-BOUNDARY` / `SEC-WS-ORIGIN`.
- Release image provenance → Delivery `REQ-RELEASE`, Integrations `DEP-*` (base images).

## Examples / Worked scenarios

*First deploy:* `docker compose up -d` → image builds → container up on :8080, empty `presets_data` volume → operator's reverse proxy fronts `https://term.example` → `GET /` serves index; `GET /api/presets` returns `{presets:[],recentlyUsed:[]}` (`INV-PRESETS-MISSING-FILE-OK`).
*Config change:* bump `PRESET_FILE` → restart container; store re-read from the new path (`NewManager`).

## Design Decisions

| Decision | Rationale |
|---|---|
| Single compose service, no orchestrator | Personal self-host; compose is the right weight (Interview-confirmed deployment reality). |
| Config = 2 env vars only (no config file) | The app has almost nothing to configure; env is idiomatic for containers. |
| TLS/ingress delegated to proxy | Keeps the app dependency-free; standard self-host pattern. |

## Contracts

- `ENV-DEV` — `make run` ⇒ go `-tags dev`, statics from `os.DirFS("../frontend")` (live-edit), `PRESET_FILE=./data/presets.json` (the git-tracked seed; mutates on dev runs — Domain `[REVISIT]` S-17). Frontend edits hot-reload; backend needs re-run. **Fidelity matrix — unit/merge tier:** PTY = substitute (`MockSpawnFn`); FS = real temp/`fstest.MapFS`; browser DOM = jsdom substitute; network = in-process httptest. **auth:** `n/a — no auth surface exists`. Platform: linux.
- `ENV-PROD` — built binary `//go:embed static` (`frontend/` copied to `backend/static/` at docker build), Alpine runtime, `PRESET_FILE=/data/presets.json` on volume `presets_data`, `PORT` via compose env, `restart: unless-stopped`, root-in-container (REQ-CONTAINER-USER), built from git tag (REQ-DEPLOY). **Fidelity matrix — E2E/run tier (binding per spec):** PTY real (kernel ptmx); FS real (volume); browser = **bundled headless chromium (harness proxy for the operator's branded browser — recorded fidelity fact)**; network = real container ports behind operator proxy. **auth:** `n/a — no auth surface exists`. Platform: linux (alpine:3.19).
- `DEPLOY-SPEC` — single deploy unit = the Go binary (`COMPONENT-API-SERVER` + embedded `COMPONENT-STATIC-HOST`/`COMPONENT-SESSION-MGR`/`COMPONENT-PRESET-MGR`/`COMPONENT-PTY-HOST`; frontend `COMPONENT-FRONTEND-*` compiled into the served statics), `docker compose up -d --build` from a checked-out tag; `EXPOSE 8080` (host-wide bind per `SEC-BIND-HOST`); named volume `presets_data:/data`; base alpine:3.19 + bash/openssh-client/ca-certificates; multistage `golang:1.26-alpine` → runtime; **user: root (decided, REQ-CONTAINER-USER)**; scaling: 1 (no scale subject — `capacity-scaling` absent). Session affinity: **not required — single instance, in-process fan-out** (single-node state; spec's "say so" row stated here). Reproducibility: compose+Dockerfile = the provisioning artifact (`provisioning-iac` beyond it absent by trait).
- `CONFIG-PORT` — name `PORT`, string, default `"8080"`; drives `http.ListenAndServe` bind (`main.go`, `CONFIG-PORT` binding). Units: TCP port.
- `CONFIG-PRESET-FILE` — name `PRESET_FILE`, path, default `/data/presets.json`; drives preset.Manager load/save target + seed path (`main.go`, `preset.NewManager`).
- `INGRESS-EDGE` — contract: container serves plaintext HTTP on `CONFIG-PORT`; **TLS/hostname/network-auth delegated to operator reverse proxy; MUST NOT be exposed beyond trusted network** (bounds `SEC-TRUST-BOUNDARY`).
- `RUNBOOK-START-STOP` — `docker compose up -d` / `down`; logs `docker compose logs -f web-terminal`. **Canonical runbooks** (deploy/start, stop, upgrade, reset, recovery = this set; README prose promoted to this register this pass — closes informal-only `[REVISIT]`).
- `RUNBOOK-RESET-PRESETS` — stop, delete `presets_data` volume, up → empty store (`INV-PRESETS-MISSING-FILE-OK`).
- `RUNBOOK-UPGRADE` — `git checkout v0.0.x && docker compose up -d --build` (local-build canonical, REQ-DEPLOY) → run release smoke (Delivery `REQ-RELEASE-GATE`, ratified-manual runbook) → record pass in `build-status.md` release ledger. Fix-forward: no rollback image path — revert = checkout previous tag + rebuild (Delivery `REQ-NO-ROLLBACK`).
- `RUNBOOK-VOLUME-LOSS` — **single-store consistent set:** all durable state = `/data/presets.json` inside `presets_data`. Backup: `docker run --rm -v <project>_presets_data:/d -v "$PWD":/out alpine cp /d/presets.json /out/` (or host path if compose project known). Restore/migrate host: copy file into the volume the same way *before* first up, or drop at `PRESET_FILE` path. Loss = empty store, product self-heals (`INV-PRESETS-MISSING-FILE-OK`); notes unaffected (browser-local). Closes the former volume-loss gap (procedure documented; cadence remains `[FUTURE-SCOPE]` per Non-goals re-entry note).

Dev-toolchain register (`TOOL-*` — build/test-time only, not runtime `DEP-*`; co-owned with Quality):

- `TOOL-GO` — Go **1.26** pinned consistently: `go.mod` (`go 1.26`), CI (`go-version: '1.26'`), image (`golang:1.26-alpine`). One knob: version 1.26 is the contract.
- `TOOL-NODE` — Node **20** (CI `node-version: '20'`); `frontend/package.json` declares no `engines` — ⚠ the pin lives only in CI (local drift possible; honest note, no gate owed).
- `TOOL-VITEST` — test runner per `frontend/package.json` devDependencies (version per lockfile).
- `TOOL-PLAYWRIGHT` — **pinned with the E2E battery**: `@playwright/test` devDependency in `frontend/package.json`; browser build = chromium headless shell resolved by that Playwright version (browser proxy-fidelity fact recorded in `ENV-PROD`).

## Acceptance criteria

**Contract-grade self-assessment** (bar: `ENV-###` + fidelity maps + per-component deployment spec + runtime config + reproducible provisioning + key runbooks; a deployable/recoverable operator needs no guessing):

- Fidelity maps `ENV-DEV`/`ENV-PROD`: per-dependency real/substitute **per tier** (E2E fidelity binds — stated), checkable `auth: n/a — no auth surface exists` field present on both ✓, platform + browser-runtime proxy facts recorded ✓ (spec's "never simply absent" rule met).
- Deployment spec joins Architecture components to the single deploy unit incl. user, scaling `n/a` row, and the affinity "not required — in-process fan-out" statement ✓.
- Runtime config: `CONFIG-PORT`/`CONFIG-PRESET-FILE` as-is (behavior-shaping keys; bind-port kept as minted ID, no rename) + `REQ-SECRETS-ENV` negative ✓.
- Provisioning: compose+Dockerfile = reproducible artifact; manual-hosts `absent` trait recorded ✓.
- Runbooks: start/stop, reset, upgrade (canonical local-build), **volume-loss (consistent-set single store)** ✓; backup cadence remains `deferred` with re-entry note (single-store rule satisfied — one store *is* the consistent set).
- Ingress/edge: delegation + prose-policy decision + host-bind fact recorded (§REQ-INGRESS, cross-ref `SEC-BIND-HOST`) ✓.
- **Residuals:** none — compose `logging:` limits + healthcheck landed (Observability); `Verified` awaits a reproduced deploy at the next release (release smoke ratified-manual — no automation owed).
