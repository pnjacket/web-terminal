---
artifact: product-doc
role: concern
concern-id: domain-and-data
behavior: core
trigger: always
in-scope-subaspects: [domain-entities-relationships, identifiers, business-invariants-rules, lifecycle-states, persistence-storage-schema, consistency-transactions, reference-seed-data]
current-rung: contract-grade
status: published
version: 0.4.0
---

# Domain & Data — web-terminal

> The domain model (sessions, presets, notes), its persistence, and the invariants.

## Purpose & Scope

Covers the four domain entities (server-side Session, Preset, the persisted PresetStore document; client-side NoteTab), their identifiers, lifecycles, persistence schemas, and the cross-concern invariant register (`INV-###`) referenced by Interfaces, UX, and Quality. No database exists: persistence is one JSON file (presets) and browser `localStorage` (notes); sessions are in-memory only.

## Non-goals / Out-of-scope

- `migrations-versioning` — **absent**: no DB/schema evolution; the two persisted documents have no version field and no migration subject (single-operator, can delete/recreate either).
- `data-classification-tags` (and `pii`/`sensitive`/`secret`) — **absent**: no PII, no sensitive fields, no secret material; all persisted data is the operator's own.
- **Server-side notes storage** — **absent**: notes are permanently browser-local by policy. The absence is deliberate, not pending work; consequence accepted: notes are orphaned in the browser once the session UUID dies. `[REVISIT]` — is the orphaned-localStorage cleanup (dead keys accumulating) ever worth a client-side GC?
- **Session persistence across server restarts** — **absent**: the registry is in-memory only; PTY processes cannot survive a restart anyway.

## Requirements

- **Session identity**: server-generated **UUIDv4**, canonical lowercase 8-4-4-4-12. Unique name per *active* session (names free to recycle after exit/kill, and freed by a rename); the name is **mutable** — a rename replaces it under the same guards as create (`INV-SESSION-NAME-*`), while the id never changes. The uniqueness check and the name write run as one step serially under the session registry's lock against the in-memory registry — the store cannot represent a duplicate active name while the process lives (by-construction: single-process, in-memory, mutex-serialized).
- **Preset identity**: client-generated **UUIDv4** (the browser's native UUID generator; on browsers without one, a pseudo-random fallback in v4 format — format-compliant, entropy-deficient, `[REVISIT]`), canonical lowercase form enforced by nothing server-side (format is a client convention). The store is replaced wholesale via `PUT` (full-replace semantics, not patch).
- **Concurrency posture**: **single browser tab by design** (owner decision): two tabs full-PUTting the store is last-write-wins; lost-update protection (ETag/version) is **out of scope**, risk accepted at single-operator scale.
- **Preset MRU**: `recentlyUsed` is MRU order, max 10, deduplicated, filtered to existing IDs — see invariants.
- **Note identity**: client-generated **UUIDv4** per tab; document keyed by session UUID at localStorage key `wt:notes:${sessionId}` — **key derivation contract**: literal prefix `wt:notes:` + the session's UUIDv4 string verbatim, no encoding/case transforms. Tab `name` is a derived value: local-timezone `${YYYY}${MM}${DD}-${HH}:${mm}`, zero-padded, captured at tab creation, never updated (collision-prone by design — identity is the UUID, the name is display-only).
- **Presets file**: seed state, not a configuration API — edits-in-git-and-deploy is **not** a supported workflow; runtime writes are the real state.
- **Session lifecycle**: created (`POST`) → running (`bash --login` under PTY) → attached (0..1 WS clients; new attach displaces) → terminated — **by any stream end**: client `DELETE`, clean bash exit (PTY EOF), *or PTY read error (failures are indistinguishable to clients, by decision; `closed` message then registry removal)*. Never persisted; restart wipes the registry. Full state table under Contracts.
- **Consistency**: the preset store has a single writer (lock-guarded load/save); atomic temp+rename file write at mode 0600; no multi-entity transactions exist (only two entity families server-side, no cross-entity mutation in one operation).
- **Seed data**: a version-controlled presets file is the `ENV-DEV` seed store. `[REVISIT]` — the dev run points `PRESET_FILE` at that tracked file, so normal dev use mutates version-controlled state; the fix belongs to the code owner.

## Open Questions

- None open. (Multi-tab concurrency is an accepted posture. The remaining `[REVISIT]`s — dead-note GC, dev seed-file mutation, UUID fallback entropy — are code-owner items, not product unknowns.)

## Dependencies & Cross-references

- Referenced by: `API-*` and `EVT-WS-*` (Interfaces) read/write `ENTITY-*`; `SCREEN-*` (UX) render them; Quality's coverage map binds each `INV-###`.
- Persistence path: `CONFIG-PRESET-FILE` (Operations) selects the persistence path these entities live at.

## Examples / Worked scenarios

*MRU after use:* presets = [A,B,C]; `POST /api/presets/B/use` → `recentlyUsed: ["B"]`; use C, then B → `["B","C"]`; 11 distinct uses keep exactly the 10 most recent; deleting preset B server-side drops it from `recentlyUsed` on the next mark-used and on every `PUT`.

## Design Decisions

| Decision | Rationale |
|---|---|
| File persistence over SQLite | Zero-infrastructure self-host; the store is tiny and human-inspectable. (`ADR-0001`, Architecture) |
| Full-replace `PUT` for presets | Client owns the editing session; server stays stateless about editing. Accepted lost-update risk under single-operator. |
| Notes keyed by session UUID in browser | Notes live and die with the browser-context view of a session; permanent client-only policy. |

## Contracts

Entities (all server-JSON is snake_case, localStorage camelCase):
- `ENTITY-SESSION` — Fields: `id` (string, UUIDv4, server; immutable), `name` (string, unique among active — `INV-SESSION-NAME-UNIQUE`, ≤64 Unicode code points — `INV-SESSION-NAME-MAXLEN`; set at create, replaceable by `API-RENAME-SESSION` — `INV-SESSION-RENAME-PRESERVES`), `created_at` (RFC3339), `last_active` (RFC3339; stamped on every PTY output read), `connected` (bool — live WS client attached). Unexported PTY/scrollback/channel machinery is not part of the contract. Volatile: never persisted. No process id is exposed.
- `ENTITY-PRESET` — Fields: `id` (string, **UUIDv4**, client-generated), `title` (string), `content` (string, command text/snippet; no shell-dialect constraint).
- `ENTITY-PRESET-STORE` — the persisted document shape of `PRESET_FILE` (JSON, 2-space indent): `presets` ([]Preset, nil-normalized to `[]`), `recentlyUsed` ([]string, MRU — governed by `INV-MRU-CAP`, `INV-MRU-DEDUP`, `INV-MRU-FILTER-EXISTING`, `INV-MRU-SILENT-NONEXISTENT`). Written atomically at 0600.
- `ENTITY-NOTE-TAB` — client document in localStorage at `wt:notes:${sessionId}`: `{tabs: [Tab], activeTabId}`, Tab = `{id (UUIDv4), name (derived display string — see Requirements), content (markdown), readonly (bool), createdAt (epoch ms)}`. Realized only in `LIB-NOTE-EDITOR`; no server counterpart by policy.

**Relationships (explicit):**
- Store → presets: `ENTITY-PRESET-STORE` **contains** `ENTITY-PRESET` (1..n, embedded array) and **references** preset IDs (string-only, filtered — `INV-MRU-FILTER-EXISTING`) — referential integrity runs one way: no preset may be missing while still listed in `recentlyUsed`.
- Note → session: `ENTITY-NOTE-TAB` **references** `ENTITY-SESSION.id` only through the localStorage key derivation; the reference is *soft* (no server join) — note docs outlive and precede their session's life (orphan `[REVISIT]`, see Non-goals).
- Session: `ENTITY-SESSION` has **no persisted relationships** (volatile root).

**Session lifecycle states (contract):**

| State | Entry | Observable | Exit |
|---|---|---|---|
| created | `POST /api/sessions` passes guards (name required/≤64/unique) → UUID assigned, PTY spawned | appears in list (`connected: false`) | DELETE → terminated; PTY end → terminated; rename → created (self-transition, name only) |
| attached | WS handshake to session.id (must exist — `INV-WS-SESSION-MUST-EXIST`) | `connected: true`; prior client displaced (`INV-CLIENT-SINGLETON-KICK`) | WS close (client gone, session *survives* — back to created-observables); PTY end → terminated; rename → attached (self-transition, name only; attached client told via `EVT-WS-RENAMED`) |
| terminated | any PTY stream end (EOF **or read error** — unified) or client DELETE | `closed` message to attached client, removed from list | final; no resurrection (restart wipes all); rename → 404 |

Terminal transitions are irreversible; there is no pause/resume/restart transition anywhere in the model. Rename is the only non-lifecycle mutation: it changes `name` and nothing else (`INV-SESSION-RENAME-PRESERVES`).

**NoteTab lifecycle states:** `draft` (editable) → `sent` (readonly — **terminal**, no un-send in the model) → deleted (readonly-only delete paths; last deletion regenerates a fresh `draft` — `INV-NOTE-ALWAYS-ONE-TAB`).

Invariants (rule · enforcement · observed by — tests are candidate Verified evidence for Delivery, not a rung claim; each ID's enforcement locations and asserting tests are bound in the binding map):

| ID | Rule | Enforcement | asserted_by |
|---|---|---|---|
| `INV-SESSION-NAME-UNIQUE` | No two active sessions share a name (exact, case-sensitive match), on create **and on rename**; check-and-write is atomic against concurrent creates and renames, so of two racing requests for one name exactly one succeeds; renaming a session to its own current name is not a conflict | session registry, on create and on rename → 409 | unit (create, rename, concurrent-rename race) + HTTP integration (create, rename) ✓ |
| `INV-SESSION-NAME-REQUIRED` | Session name is non-empty, on create and on rename | shared name check in the HTTP layer → 400 | HTTP integration (create, rename) + unit name-check ✓ |
| `INV-SESSION-NAME-TRIM` | Name is trimmed server-side on create and on rename; **empty-after-trim → 400** (whitespace-only names rejected — owner decision) | shared name check in the HTTP layer, on create and rename | HTTP integration (whitespace-only and trimmed names on create; invalid and valid renames) + unit name-check ✓ |
| `INV-SESSION-NAME-MAXLEN` | Session name ≤ 64 characters, counted as **Unicode code points** after trimming (not bytes), enforced **server-side** on create and on rename; the browser input limit is a hint only | shared name check in the HTTP layer, used by create and rename | HTTP integration (bytes and code points, create and rename) + unit name-check ✓ |
| `INV-SESSION-RENAME-PRESERVES` | A rename changes only `name`: `id`, `created_at`, `last_active`, `connected`, the PTY process, its scrollback and the attached client are unchanged; renaming to the current name changes nothing | session registry rename (writes the name only) | unit + live WebSocket integration ✓ |
| `INV-SESSION-AUTOCLEAN-ON-EXIT` | Bash exit (PTY EOF) removes the session from the registry | PTY read loop → registry removal | unit |
| `INV-SCROLLBACK-CAP-1MB` | Per-session scrollback capped at 1 MiB (`1<<20`), oldest bytes truncated | scrollback buffer write | unit |
| `INV-CLIENT-SINGLETON-KICK` | At most one WS client per session; a new attach displaces the previous one | session client assignment | unit + WS integration |
| `INV-CLEARCLIENT-OWNERSHIP` | A detaching client clears session state only if it is still the current owner | session client release | unit |
| `INV-WS-SESSION-MUST-EXIST` | WS handshake to an unknown session fails 404 without upgrading | WS handshake handler | WS integration |
| `INV-RESIZE-POSITIVE-DIMS` | Resize applied only when `cols>0 && rows>0` | resize-dimension guard in the WS handler | unit ✓ |
| `INV-MRU-CAP` | `recentlyUsed` holds ≤ 10 IDs, newest first | preset store mark-used | unit |
| `INV-MRU-DEDUP` | A used ID is prepended once; duplicates dropped | preset store mark-used | unit |
| `INV-MRU-FILTER-EXISTING` | `recentlyUsed` never contains IDs absent from `presets` (on mark-used and on PUT) | preset store mark-used; PUT handler | unit + HTTP integration |
| `INV-MRU-SILENT-NONEXISTENT` | Marking an unknown preset used is a silent no-op (200) | preset store mark-used; use handler | unit + HTTP integration |
| `INV-PRESETS-ATOMIC-WRITE` | Store persistence = temp file + rename, mode 0600 | preset store atomic write | unit (concurrent save, failed save keeps the original, no temp residue) ✓ |
| `INV-PRESETS-MISSING-FILE-OK` | Missing preset file at startup yields an empty store, not an error | preset store startup load | unit |
| `INV-XSS-ESCAPE-HTML` | Every user-controlled string is HTML-escaped (`LIB-UTILS`) before markup insertion into the DOM | escaping helper + its call sites | unit (XSS payload neutralised; rename control renders text) |
| `INV-NOTE-NO-EMPTY-SEND` | Send ignores whitespace-only content | note editor send | unit |
| `INV-NOTE-SEND-MARKS-READONLY` | Successful Send marks the tab readonly, opens a fresh tab, refocuses the terminal | note editor send | unit |
| `INV-NOTE-DELETE-READONLY-ONLY` | Delete / Delete-All act only on readonly tabs | note editor delete paths | unit (readonly guard) |
| `INV-NOTE-ALWAYS-ONE-TAB` | The tab list is never left empty; deletion recreates a default tab | note editor delete paths + state load | unit (both delete arms) |
| `INV-NOTE-STATE-RECOVERY` | Corrupt/mismatched localStorage → fresh default tab / reset `activeTabId` | note editor state load | unit (corrupt store; missing active id) |
| `INV-SPLIT-CLAMP` | Terminal/editor split clamped to 15–85% of the layout | client policy helper + split drag handler | unit ✓ + E2E clamp spec |
| `INV-WS-RECONNECT-POLICY` | Reconnect ≤ 10 attempts, exponential backoff capped 10s; suppressed on ended/displaced/unloading | client policy helper + reconnect scheduler | unit ✓ + E2E reconnect spec |

## Acceptance criteria

**Contract-grade self-assessment** (bar: entities+types+ids / relationships / checkable `INV-###` / lifecycle states / schema — implementer or test can proceed without guessing):

- Entities: typed fields + id formats (UUIDv4 canonical; key derivations) ✓ — `ENTITY-SESSION`, `ENTITY-PRESET`, `ENTITY-PRESET-STORE`, `ENTITY-NOTE-TAB`.
- Relationships + lifecycle state tables (including irreversible-terminal + failure transitions) ✓.
- Invariants: 25 × `INV-###`, each a checkable condition with named enforcement mechanism (incl. the uniqueness by-construction note) ✓; uniqueness/derived-key bars met (single-tab posture removes any concurrency advisory; tab-name derivation specified).
- Classification tags: **absent-scope** (no sensitive fields — Non-goals) — nothing to tag.
- Storage schema (in-scope `persistence-storage-schema`): presets JSON keys/mode/atomicity + localStorage key+shape ✓; no `migrations-versioning` (absent-scope).
- **Residuals:** none. `Verified` is a Delivery call.
