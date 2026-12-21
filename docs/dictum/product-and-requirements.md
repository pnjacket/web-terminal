---
artifact: product-doc
role: concern
concern-id: product-and-requirements
behavior: core
trigger: always
in-scope-subaspects: [problem-motivation, target-users-personas, goals-success-criteria, capability-register, stakeholders-decision-makers, constraints-assumptions, risks]
current-rung: contract-grade
status: published
version: 0.4.0
---

# Product & Requirements — web-terminal

> What web-terminal is, who it is for, and the capability map the rest of this set traces to.

## Purpose & Scope

web-terminal is a self-hosted web application that gives a single developer-operator shell access to the machine it runs on from a browser — interactive terminal sessions plus two workflow aids: per-session scratch **notes** and shared command **presets**. This concern covers motivation, persona, success criteria, and the capability register (`CAP-###`). Interface shapes live in Interfaces & Contracts; components in Architecture.

## Non-goals / Out-of-scope

- **Market / competitive context** — `absent`: personal tool; no market or competitive subject exists (trait fact).
- **Multi-user product features** (accounts, sharing, permissions) — `absent`: the product is single-operator by policy (see Security trust boundaries); no other user class is contemplated.
- **Remote-host terminal access from the UI** — `absent`: sessions run on the host the server runs on; reaching *other* boxes happens inside the shell (the container image ships `openssh-client` for that), not as a product feature.

## Requirements

- **REQ-PROBLEM — browser-to-host shell without SSH ceremony.** The operator reaches a login shell on a server they administer from a plain browser tab, without setting up a local SSH client per machine.
- **REQ-PERSONA — see `PERSONA-DEV-OPERATOR`.**
- **REQ-SUCCESS — see `SUCCESS-USAGE-DAILY`.**
- **REQ-CAPABILITIES — see the Contracts section: `CAP-SESSION-MGMT`, `CAP-PRESET-MGMT`, `CAP-NOTES`, `CAP-APP-HOSTING`.**
- **REQ-STAKEHOLDER — the operator is also the sole decision-maker and the sole deployer** (docker compose on their own server(s)).
- **CONSTRAINTS**: single trusted network (no authN/authZ by design); sessions are volatile (in-memory, lost on server restart, by design); notes are browser-local by permanent policy (see Domain & Data Non-goals).

- **REQ-SUCCESS-MODEL** — product success is defined **test-only** (owner decision): `SUCCESS-USAGE-DAILY` **is** the E2E-STANDARD battery passing end-to-end against a deployed instance (all `CAP` success refs green). No usage telemetry, no quantitative daily-use metric exists or is owed (privacy stance intact).
- **REQ-MOBILE-JOURNEY** — phone/tablet use **is in scope** (owner decision) as a **secondary journey within `CAP-SESSION-MGMT`**: view session list, attach, observe output, minimal input. Presets/notes on mobile: best-effort (existing layout), not a targeted journey. Realized by UX `JOURNEY-MOBILE-ATTACH` and the phone project of the E2E battery.
- **REQ-NFR-POINTERS** — non-functional targets resolve to home concerns (this doc links, never owns): trust boundary / authz posture → Security & Privacy; resource budgets → Performance & Scalability; release fidelity & smoke → Delivery Process; data retention/locality → Domain & Data (localStorage policy) & Security & Privacy.
- **REQ-CAP-SCOPE** — every register capability below carries an explicit in/out-of-scope mark; all four are **in scope**.

## Open Questions

- None.

## Dependencies & Cross-references

Consumed downstream: `CAP-SESSION-MGMT`, `CAP-PRESET-MGMT`, `CAP-NOTES`, `CAP-APP-HOSTING` → realized by Interfaces (`API-*`, `EVT-WS-*`, `ROUTE-*`), Architecture components, and UX `SCREEN-*`.

## Examples / Worked scenarios

*A day of use:* operator opens `https://…/` → sees the session table → creates session "work" → connects → a `bash --login` shell appears in the browser → pastes a command from the preset popup → drafts a note in the right panel and Sends it into the terminal → closes the tab; the session keeps running and is reattachable (single client at a time).

## Design Decisions

| Decision | Rationale |
|---|---|
| Single-operator, trusted-network product (not multi-tenant) | Cuts the entire authN/authZ/tenant surface; the operator is the user. Recorded as security policy (Security & Privacy). |
| Workflow aids (notes, presets) live beside the terminal, not in external tools | The per-session context is the organizing unit of the tool. Rationale owner-ratified. |

## Contracts

- `PERSONA-DEV-OPERATOR` — a developer-operator (the product owner themself) who administers their own server(s) and wants browser shell access plus per-session scratch notes and shared command snippets. Usage contexts: **desktop browser (primary)** and **phone/tablet browser (secondary journey, REQ-MOBILE-JOURNEY)**.
- `SUCCESS-USAGE-DAILY` — **observable check (test-only, REQ-SUCCESS-MODEL):** the `E2E-STANDARD` battery (Quality) passes end-to-end against a deployed instance — every `SUCCESS-*` check below green in one run. No telemetry; verification is gated exactly as Quality/Delivery gate `Verified`.
- `SUCCESS-SESSION-MGMT` — E2E: create→attach→type→see output→kill, plus reconnect-after-drop, two-client displacement, and rename (from the list and from the session page, with an open session tab retitled without reload and a duplicate name rejected), asserted on rendered terminal/DOM state. Check: E2E battery session rows green (`API-*`/`EVT-WS-*` integration rows corroborate).
- `SUCCESS-PRESET-MGMT` — E2E + integration: preset create/read/update/use-insert, store survives server restart (file persistence), MRU order reflects recent use. Check: corresponding battery rows + `API-PUT-PRESETS`/`CONFIG-PRESET-FILE` integration rows green.
- `SUCCESS-NOTES` — E2E: draft tab→Send flips readonly + terminal receives text; copy; export download matches `OUT-NOTES-EXPORT` (filename, oldest-first). Check: battery notes rows + export-shape assertion green.
- `SUCCESS-APP-HOSTING` — deployed instance serves landing + session pages and static assets (`ROUTE-*`), compose service healthy. Check: page-route integration assertions + compose healthcheck green.
- `CAP-SESSION-MGMT` — **In scope. Success ref: `SUCCESS-SESSION-MGMT`.** Create / list / attach / rename / kill interactive terminal sessions on the host, with reconnect, output replay, and one-client-per-session displacement. Renaming keeps a session's name in step with its purpose without losing its shell state. Constituent contracts: `ENTITY-SESSION`, `API-LIST-SESSIONS`, `API-CREATE-SESSION`, `API-RENAME-SESSION`, `API-KILL-SESSION`, `API-WS-SESSION`, `EVT-WS-INPUT`, `EVT-WS-RESIZE`, `EVT-WS-OUTPUT`, `EVT-WS-CLOSED`, `EVT-WS-DISPLACED`, `EVT-WS-RENAMED`, `CONTROL-RENAME`, `LIB-TERMINAL-ADAPTER`, `LIB-SESSION-MANAGER`, `SCREEN-LANDING`, `SCREEN-SESSION`.
- `CAP-PRESET-MGMT` — **In scope. Success ref: `SUCCESS-PRESET-MGMT`.** A shared library of titled command snippets with atomic file persistence and a most-recently-used list. Constituent contracts: `ENTITY-PRESET`, `ENTITY-PRESET-STORE`, `API-GET-PRESETS`, `API-PUT-PRESETS`, `API-USE-PRESET`, `LIB-PRESET-MANAGER`, `LIB-PRESET-UI`, `CONFIG-PRESET-FILE`.
- `CAP-NOTES` — **In scope. Success ref: `SUCCESS-NOTES`.** Per-session, browser-local markdown scratch tabs with Send-to-terminal, copy, export, and readonly-after-send semantics. Constituent contracts: `ENTITY-NOTE-TAB`, `LIB-NOTE-EDITOR`, `OUT-NOTES-EXPORT`. Storage is client-side `localStorage` by permanent policy (see Domain & Data Non-goals).
- `CAP-APP-HOSTING` — **In scope (owner decision). Success ref: `SUCCESS-APP-HOSTING`.** Serve the SPA-less frontend (pages + static assets) from the Go binary and run as a container. Constituent contracts: `ROUTE-LANDING-PAGE`, `ROUTE-SESSION-PAGE`, `ROUTE-STATIC-ASSETS`, `ENV-DEV`, `ENV-DEMO`, `ENV-PROD`, `CONFIG-PORT`.

## Acceptance criteria

**Contract-grade self-assessment** (bar: stable `CAP-###` IDs + explicit in/out marks; observable `SUCCESS-###`; stable `PERSONA-###`; NFR pointers resolve):

- Capability register: 4 CAPs, stable IDs, all explicitly in scope (REQ-CAP-SCOPE), each with a success ref ✓.
- Success criteria: all observable via named checks (E2E/integration/route rows); `SUCCESS-USAGE-DAILY` is test-only (owner decision) ✓.
- `PERSONA-DEV-OPERATOR` defined and stable, with both usage contexts (desktop primary / mobile secondary) ✓.
- NFR pointers resolve to home concerns (REQ-NFR-POINTERS); nothing NFR-owned stated as target here ✓.
- **Residuals:** none; `Verified` is gated by Delivery, not claimed here.
