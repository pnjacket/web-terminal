---
artifact: product-doc
role: concern
concern-id: security-and-privacy
behavior: baseline
trigger: always (deepened by security_risk=[network])
in-scope-subaspects: [trust-boundaries, threat-model, secrets-credential-handling]
current-rung: contract-grade
status: published
version: 0.4.0
---

# Security & Privacy — web-terminal

> Trust boundaries, the (inverted) threat model, and secrets handling for an unauthenticated, trusted-network shell host. The policy is an owner decision.

## Purpose & Scope

web-terminal executes `bash --login` on the host for whoever reaches it. Security here is therefore about the **one boundary that exists** — the network deployment perimeter — and asserting the negatives that make this safe-ish by design. It owns the `SEC-*` assertions (`POLICY-*` items belong to Governance); deep auth/authz/encryption sub-aspects are scoped out (below).

## Non-goals / Out-of-scope

Each scoped-out subject's kind, per Part 9:
- All absent (no such subject exists in the product — the trusted-network policy is the trait fact that justifies):
	- `authentication-mechanism` — **absent** (owner decision: no authN/authZ at all is the accepted stance).
	- `authorization` / `ROLE-###` — **absent** (single implicit anonymous operator).
	- `session-management` — **absent** (terminal "sessions" are not authN sessions; no cookies/tokens/CSRF surface).
	- `encryption` — **absent** (no TLS in-product; transport delegated to the deployment reverse proxy).
	- `data-protection-mechanisms-per-sensitive-field` — **absent** (no PII or secrets exist).
- `[FUTURE-SCOPE]` re-entry only if the product is ever exposed beyond a trusted network.

## Requirements

- **REQ-TRUST — `SEC-TRUST-BOUNDARY`.** The entire product is inside one trust domain: whoever can open a TCP connection to `CONFIG-PORT` is the operator and gets a shell. No in-app perimeter exists; the perimeter is network-level (reverse proxy + firewall + the operator's own host), owned by Operations.
- **REQ-THREAT — `SEC-THREAT-MODEL` (contractual negatives).** For this minimal-risk-by-deployment product the threat model states what is *assured absent*: (1) zero credentials/secrets stored or transmitted; (2) zero PII collected/persisted; (3) zero in-app auth surface (thus no credential-theft/session-hijack surface); (4) no multi-tenancy (thus no cross-tenant escape). These negatives are the contract; they hold only under the trusted-network assumption.
- **REQ-CLIENT-XSS — `SEC-CLIENT-XSS`.** Client-side XSS is the one *real* code security concern (presets/notes/session names are user data rendered into the DOM — a renamed name reaches the landing row, the status bar and the document title, all under the same rule). Mitigation: the shared HTML-escaping helper on every `innerHTML` path; presets/notes render via `textContent`. Enforced as `INV-XSS-ESCAPE-HTML`.
- **REQ-WS-ORIGIN — `SEC-WS-ORIGIN`.** The WebSocket upgrade accepts every origin (any origin may drive WS). **Accepted posture (owner decision)** — cross-origin driving tolerated under the trusted-network policy; no hardening owed. Re-entry condition stands as a *condition*, not owed work: if exposure ever widens beyond trusted operators, this flips to critical and must be tightened first.
- **REQ-AUTHZ-NEGATIVE — `SEC-AUTHZ-NONE`.** The bar's "per-interface authz (request + event surface)" is met by **contractual negative**: every `API-*` and `EVT-WS-*` element requires no role and no handshake credential (mirrors Interfaces per-element authz column and event-surface "none — trusted network"). `ROLE-###` register: `absent` (single anonymous operator). The whole authz contract = this assertion + `SEC-TRUST-BOUNDARY`.
- **REQ-BIND — `SEC-BIND-HOST`.** The compose file maps `8080:8080`; the server binds `:PORT` = **all host interfaces (0.0.0.0)**. Accepted as-is (owner decision): perimeter is the operator's network/firewall/proxy, not the binding. Recorded so `SEC-TRUST-BOUNDARY` is honest about what "network access" means in practice.
- **REQ-GOSEC — `SEC-GOSEC-EXCLUDES`.** gosec excludes individually justified: **G204** (subprocess `bash` spawn — design-inherent), **G304** (`PRESET_FILE` inclusion — operator-set env, design-inherent), **G706** (log injection via session names into stdout — **justified**: names are operator-chosen and the only log consumer is the operator; no untrusted log pipeline exists). Rationale recorded to prevent re-litigation; revisit iff logs leave the operator's hands.
- **REQ-EXEC-SCOPE — `SEC-EXEC-SCOPE`.** Every session runs as the container/host OS user; no privilege separation between sessions; the container image ships `bash`, `openssh-client`, `ca-certificates`. Blast radius = that user's privileges; containerization is the only isolation (Operations).
- **REQ-STORE-PERM — `SEC-STORE-PERM`.** Preset file written at mode 0600 (`INV-PRESETS-ATOMIC-WRITE`); defense-in-depth, low stakes (no secrets).
- **REQ-SCANNING — `SEC-SCANNING`.** Dependency security via CI: govulncheck, Trivy fs (HIGH/CRITICAL fail), npm audit (high), gosec (excludes G204/G304/G706 by config). This compensates for the no-auth design (Quality REQ-GATES).

## Open Questions

- None.

## Dependencies & Cross-references

- Trust boundary lands on the host/proxy: `ENV-PROD`, `ENV-DEMO`, `ENV-DEV` (Operations).
- `SEC-CLIENT-XSS` realizes/relates `INV-XSS-ESCAPE-HTML` (Domain), `LIB-UTILS`/`LIB-TERMINAL-ADAPTER` (Interfaces).
- `SEC-WS-ORIGIN` guards `API-WS-SESSION`/`EVT-WS-*` (Interfaces).
- `SEC-EXEC-SCOPE` realizes `COMPONENT-PTY-HOST` (Architecture); container isolation → Operations.
- Scanning gates → Delivery merge/release gate, Quality REQ-GATES.

## Examples / Worked scenarios

*Why origin matters:* operator, on the corporate VPN, visits a hostile page while a web-terminal session has no active client attached. That page's JS opens `wss://web-terminal/api/sessions/{id}/ws` — the origin-permissive upgrade allows it, and it can now type into the shell. Under the trusted-network assumption (only the operator reaches the port) the attack is unreachable; the moment a colleague/internet can reach it, `SEC-WS-ORIGIN` becomes critical. The operator keeps the port within trusted operators.

## Design Decisions

| Decision | Rationale |
|---|---|
| No product-level authN/authZ | Single self-hosted operator; a login page over a shell host is security theater when the network is the perimeter. **By design (owner decision).** |
| TLS delegated to reverse proxy | Standard for a single-service self-host; keeps the app dependency-free. Owner runs Caddy/nginx/Tailscale in front. |
| Same-origin hosting (pages+API one binary) | Removes CORS and most injection-into-transit surface; enables but does not enforce same-origin WS. |

## Contracts

Security assertions (Baseline minimum — scoped to whatever risk the network trait pulled in). This concern's Contract-grade surface is exactly such assertions (spec 11.7: for minimal-risk products the whole surface may be `SEC-###` negatives/hygiene); each carries an observable check:

- `SEC-TRUST-BOUNDARY` — one trust domain; network access to `CONFIG-PORT` == full operator. No in-app perimeters. **Check:** `SEC-BIND-HOST` fact + deployment config review (compose ports, firewall); no app-level test possible by construction.
- `SEC-BIND-HOST` — `:PORT` / `8080:8080` host-wide binding accepted as-is; perimeter = network. **Check:** inspection — the server's listen address carries no host part, and the compose file publishes `8080:8080` on all host interfaces.
- `SEC-THREAT-MODEL` — contractual negatives: no secrets stored (→ `SEC-SECRETS-NONE`), no PII collected (→ `SEC-PII-NONE`), no in-app auth surface (→ `SEC-AUTHZ-NONE`), no multi-tenancy. **Check:** conjunct of the four rows below.
- `SEC-SECRETS-NONE` — asserts absence of credentials/secrets material; env reads are `PORT`/`PRESET_FILE` only. **Check:** manual inspection — the server's only environment reads are `PORT` and `PRESET_FILE`; automated secret-scan unnecessary (govulncheck/Trivy already run; owner decision: auto test `n/a`).
- `SEC-PII-NONE` — no PII collected/persisted (presets = command text; notes = operator's, browser-local; names = operator-chosen). **Check:** field-classification review against Domain tags (manual, `n/a` automation).
- `SEC-AUTHZ-NONE` — every `API-*`/`EVT-WS-*` requires no role/credential (contractual negative; mirrors Interfaces authz columns). **Check:** Interfaces element-table audit; any future route must either stay in this assertion or spawn a real `ROLE-###` (re-entry trigger).
- `SEC-CLIENT-XSS` — DOM XSS is the primary *present* risk; contract = every user-controlled string escaped (`INV-XSS-ESCAPE-HTML`) before `innerHTML` or inserted via `textContent`. **Check:** unit tests of the HTML-escaping helper and of the rename control's text-only rendering ✓; render-path table **not contractual** (owner decision: unit coverage + review sufficient — partial row; a DOM audit rides along when a change touches those paths).
- `SEC-WS-ORIGIN` — allow-all origin check, **accepted posture (decided)**; condition note: flips critical if exposure widens. **Check:** inspection — the WebSocket upgrader's origin check accepts every origin; no tightening owed.
- `SEC-EXEC-SCOPE` — sessions run as the container OS user; no per-session isolation; blast radius = that user. **Check:** inspection of the image build and the compose file — no non-root user, no capability drops beyond defaults.
- `SEC-STORE-PERM` — preset file mode 0600. **Check:** unit assertion on the written file's mode bits.
- `SEC-GOSEC-EXCLUDES` — G204/G304/G706 exclusions with recorded justifications (REQ-GOSEC). **Check:** inspection — the linter configuration enables gosec with exactly G204, G304 and G706 excluded, and exempts test files from gosec and errcheck; gosec runs **via golangci-lint** in the CI lint gate (no standalone gosec step); + this rationale text.
- `SEC-SCANNING` — supply-chain enforcement (govulncheck, Trivy fs, npm audit — CI steps; gosec — lint gate). **Check:** inspection — the CI workflow runs each of these steps + Quality REQ-GATES ✓.

## Acceptance criteria

**Contract-grade self-assessment** (bar scoped to pulled-in risk: trust boundaries + secrets + contractual negatives; authn/authz/session-mgmt/encryption `absent` with the trusted-network trait as justification; `SEC-###` assertions referenceable and coverable, each with an observable check):

- Per-interface authz (request + event surface) = `SEC-AUTHZ-NONE` contractual negative, mirroring Interfaces ✓ (spec blesses all-negative surfaces for minimal-risk products).
- Every `SEC-*` carries a named check (inspection rows marked as such; only genuinely testable rows owed a test) ✓.
- Secrets & PII: `SEC-SECRETS-NONE`/`SEC-PII-NONE` assert-and-verify rows ✓.
- Accepted postures (WS origin allow-all; gosec excludes justified; host-wide binding) each carry a recorded flip condition ✓.
- **Residuals:** none — flip-condition notes are conditions, not debt.
