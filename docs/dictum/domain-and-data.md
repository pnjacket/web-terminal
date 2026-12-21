---
artifact: product-doc
role: concern
concern-id: domain-and-data
behavior: core
trigger: always
in-scope-subaspects: [domain-entities-relationships, identifiers, business-invariants-rules, lifecycle-states, persistence-storage-schema, consistency-transactions, reference-seed-data]
current-rung: contract-grade
status: published
version: 0.3.0
---

# Domain & Data — web-terminal

> The domain model (sessions, presets, notes), its persistence, and the invariants. Reverse-authored from code at `c544a3c` — structure is code-proven; intent markers are interview state.

## Purpose & Scope

Covers the four domain entities (server-side Session, Preset, the persisted PresetStore document; client-side NoteTab), their identifiers, lifecycles, persistence schemas, and the cross-concern invariant register (`INV-###`) referenced by Interfaces, UX, and Quality. No database exists: persistence is one JSON file (presets) and browser `localStorage` (notes); sessions are in-memory only.

## Non-goals / Out-of-scope

- `migrations-versioning` — **absent**: no DB/schema evolution; the two persisted documents have no version field and no migration subject (single-operator, can delete/recreate either).
- `data-classification-tags` (and `pii`/`sensitive`/`secret`) — **absent**: operator-confirmed no PII, no sensitive fields, no secret material; all persisted data is the operator's own.
- **Server-side notes storage** — **absent**: notes are permanently browser-local by policy (interview-confirmed). The absence is deliberate, not pending work; consequence accepted: notes are orphaned in the browser once the session UUID dies. `[REVISIT]` — is the orphaned-localStorage cleanup (dead keys accumulating) ever worth a client-side GC?
- **Session persistence across server restarts** — **absent**: as-built behavior (in-memory registry; README states it); PTY processes cannot survive anyway.

## Requirements

- **Session identity**: server-generated **UUIDv4** (`uuid.New()`), canonical lowercase 8-4-4-4-12. Unique name per *active* session (names free to recycle after exit/kill, and freed by a rename); the name is **mutable** — a rename replaces it under the same guards as create (`INV-SESSION-NAME-*`), while the id never changes. The uniqueness check and the name write run as one step serially under the `Manager` mutex against the in-memory registry — the store cannot represent a duplicate active name while the process lives (by-construction: single-process, in-memory, mutex-serialized).
- **Preset identity**: client-generated **UUIDv4** (`crypto.randomUUID`; `Math.random`-based v4-format fallback for pre-`randomUUID` browsers — format-compliant, entropy-deficient, `[REVISIT]` smell), canonical lowercase form enforced by nothing server-side (format is a client convention). The store is replaced wholesale via `PUT` (full-replace semantics, not patch).
- **Concurrency posture**: **single browser tab by design** (owner-adjudicated; the excavation assumption on this is closed): two tabs full-PUTting the store is last-write-wins; lost-update protection (ETag/version) is **out of scope**, risk accepted at single-operator scale.
- **Preset MRU**: `recentlyUsed` is MRU order, max 10, deduplicated, filtered to existing IDs — see invariants.
- **Note identity**: client-generated **UUIDv4** per tab; document keyed by session UUID at localStorage key `wt:notes:${sessionId}` — **key derivation contract**: literal prefix `wt:notes:` + the session's UUIDv4 string verbatim, no encoding/case transforms. Tab `name` is a derived value: local-timezone `${YYYY}${MM}${DD}-${HH}:${mm}`, zero-padded, captured at tab creation, never updated (collision-prone by design — identity is the UUID, the name is display-only).
- **Presets file**: seed state, not a configuration API (interview-confirmed) — edits-in-git-and-deploy is **not** a supported workflow; runtime writes are the real state.
- **Session lifecycle**: created (`POST`) → running (`bash --login` under PTY) → attached (0..1 WS clients; new attach displaces) → terminated — **by any stream end**: client `DELETE`, clean bash exit (PTY EOF), *or PTY read error (failures are indistinguishable to clients — DocLevelup-confirmed as-is posture; `closed` message then registry removal)*. Never persisted; restart wipes the registry. Full state table under Contracts.
- **Consistency**: single-writer `preset.Manager` (mutex-guarded load/save); atomic temp+rename file write at mode 0600; no multi-entity transactions exist (only two entity families server-side, no cross-entity mutation in one operation).
- **Seed data**: `backend/data/presets.json` (git-tracked) is the dev-env seed store. `[REVISIT]` — `make run` points `PRESET_FILE` at this tracked file, so normal dev use mutates version-controlled state (smell S-17; fix owed by code owner).

## Open Questions

- None open. (Multi-tab concurrency: adjudicated accepted posture. Remaining `[REVISIT]`s — dead-note GC, seed-file mutation (S-17), UUID fallback entropy — are carried items for the code owner, not product unknowns.)

## Dependencies & Cross-references

- Referenced by: `API-*` and `EVT-WS-*` (Interfaces) read/write `ENTITY-*`; `SCREEN-*` (UX) render them; Quality's coverage map binds each `INV-###`.
- `CONFIG-PRESET-FILE` (Operations) selects the persistence path these entities live at.

## Examples / Worked scenarios

*MRU after use:* presets = [A,B,C]; `POST /api/presets/B/use` → `recentlyUsed: ["B"]`; use C, then B → `["B","C"]`; 11 distinct uses keep exactly the 10 most recent; deleting preset B server-side drops it from `recentlyUsed` on the next MarkUsed and on every `PUT`.

## Design Decisions

| Decision | Rationale |
|---|---|
| File persistence over SQLite | Zero-infrastructure self-host; the store is tiny and human-inspectable. (`ADR-0001`, Architecture) |
| Full-replace `PUT` for presets | Client owns the editing session; server stays stateless about editing. Accepted lost-update risk under single-operator. |
| Notes keyed by session UUID in browser | Notes live and die with the browser-context view of a session; permanent client-only policy (interview-confirmed). |

## Contracts

Entities (field detail as-built; all server-JSON is snake_case, localStorage camelCase):
- `ENTITY-SESSION` — `backend/session/model.go:Session`. Fields: `id` (string, UUIDv4, server; immutable), `name` (string, unique among active — `INV-SESSION-NAME-UNIQUE`, ≤64 Unicode code points — `INV-SESSION-NAME-MAXLEN`; set at create, replaceable by `API-RENAME-SESSION` — `INV-SESSION-RENAME-PRESERVES`), `created_at` (RFC3339), `last_active` (RFC3339; stamped on every PTY output read), `connected` (bool — live WS client attached). Unexported PTY/scrollback/channel machinery is not part of the contract. Volatile: never persisted. The `pid` field claimed by SPEC.md **does not exist** (doc superseded; `[REVISIT]` closed by supersession).
- `ENTITY-PRESET` — `backend/preset/model.go:Preset`. Fields: `id` (string, **UUIDv4**, client-generated), `title` (string), `content` (string, command text/snippet; no shell-dialect constraint).
- `ENTITY-PRESET-STORE` — `backend/preset/model.go:PresetStore`; the persisted document shape of `PRESET_FILE` (MarshalIndent 2): `presets` ([]Preset, nil-normalized to `[]`), `recentlyUsed` ([]string, MRU — governed by `INV-MRU-CAP`, `INV-MRU-DEDUP`, `INV-MRU-FILTER-EXISTING`, `INV-MRU-SILENT-NONEXISTENT`). Written atomically at 0600.
- `ENTITY-NOTE-TAB` — client document in localStorage at `wt:notes:${sessionId}`: `{tabs: [Tab], activeTabId}`, Tab = `{id (UUIDv4), name (derived display string — see Requirements), content (markdown), readonly (bool), createdAt (epoch ms)}`. Realized only in `LIB-NOTE-EDITOR`; no server counterpart by policy.

**Relationships (explicit):**
- `ENTITY-PRESET-STORE` **contains** `ENTITY-PRESET` (1..n, embedded array) and **references** preset IDs (string-only, filtered — `INV-MRU-FILTER-EXISTING`) — referential integrity runs one way: no preset may be missing while still listed in `recentlyUsed`.
- `ENTITY-NOTE-TAB` **references** `ENTITY-SESSION.id` only through the localStorage key derivation; the reference is *soft* (no server join) — note docs outlive and precede their session's life (orphan `[REVISIT]`, see Non-goals).
- `ENTITY-SESSION` has **no persisted relationships** (volatile root).

**Session lifecycle states (contract):**

| State | Entry | Observable | Exit |
|---|---|---|---|
| created | `POST /api/sessions` passes guards (name required/≤64/unique) → UUID assigned, PTY spawned | appears in list (`connected: false`) | DELETE → terminated; PTY end → terminated; rename → created (self-transition, name only) |
| attached | WS handshake to session.id (must exist — `INV-WS-SESSION-MUST-EXIST`) | `connected: true`; prior client displaced (`INV-CLIENT-SINGLETON-KICK`) | WS close (client gone, session *survives* — back to created-observables); PTY end → terminated; rename → attached (self-transition, name only; attached client told via `EVT-WS-RENAMED`) |
| terminated | any PTY stream end (EOF **or read error** — unified, as-is) or client DELETE | `closed` message to attached client, removed from list | final; no resurrection (restart wipes all); rename → 404 |

Terminal transitions are irreversible; there is no pause/resume/restart transition anywhere in the model. Rename is the only non-lifecycle mutation: it changes `name` and nothing else (`INV-SESSION-RENAME-PRESERVES`).

**NoteTab lifecycle states:** `draft` (editable) → `sent` (readonly — **terminal**, no un-send in the model) → deleted (readonly-only delete paths; last deletion regenerates a fresh `draft` — `INV-NOTE-ALWAYS-ONE-TAB`).

Invariants (rule · enforcement · observed by — tests are candidate Verified evidence for Delivery, not a rung claim):

| ID | Rule | Enforcement | asserted_by |
|---|---|---|---|
| `INV-SESSION-NAME-UNIQUE` | No two active sessions share a name (exact, case-sensitive match), on create **and on rename**; check-and-write is atomic against concurrent creates and renames, so of two racing requests for one name exactly one succeeds; renaming a session to its own current name is not a conflict | `session.Manager.Create` → 409; manager rename → 409 | `TestCreateNameUniqueness`, `TestCreateSessionConflict` (create); `TestRenameConflict`, `TestRenameConcurrentOneWins`, `TestRenameSessionConflict` ✓ (rename) |
| `INV-SESSION-NAME-REQUIRED` | Session name is non-empty, on create and on rename | `createSession` handler → 400; rename handler → 400 | `TestCreateSessionEmptyName` (create); `TestRenameSessionInvalidName` ✓ (rename) |
| `INV-SESSION-NAME-TRIM` | Name is trimmed server-side on create and on rename; **empty-after-trim → 400** (whitespace-only names rejected — owner-decided, closed the as-built `== ""` quirk) | enforced by the shared name check (`validSessionName`, `backend/api/sessions.go`) on create and rename | `TestCreateSessionWhitespaceName` + `TestCreateSessionNameTrimmed` ✓ (create); `TestRenameSessionInvalidName`, `TestRenameSession200` ✓ (rename) |
| `INV-SESSION-NAME-MAXLEN` | Session name ≤ 64 characters, counted as **Unicode code points** after trimming (not bytes), enforced **server-side** on create and on rename; the browser input limit is a hint only | shared name check in the HTTP layer (`validSessionName`), used by create and rename | `TestCreateSessionNameMaxLen`, `TestCreateSessionNameMaxLenCodePoints`, `TestValidSessionName` ✓ (create); `TestRenameSessionInvalidName`, `TestRenameSessionMaxLenCodePoints` ✓ (rename) |
| `INV-SESSION-RENAME-PRESERVES` | A rename changes only `name`: `id`, `created_at`, `last_active`, `connected`, the PTY process, its scrollback and the attached client are unchanged; renaming to the current name changes nothing | `session.Manager.Rename` (writes the name only) | `TestRenamePreservesSession`, `TestWSRenamedFrame` (live WebSocket) ✓ |
| `INV-SESSION-AUTOCLEAN-ON-EXIT` | Bash exit (PTY EOF) removes the session from the registry | `pty.go readLoop` → `Manager.remove` | `TestAutoRemoveOnPipeClose` |
| `INV-SCROLLBACK-CAP-1MB` | Per-session scrollback capped at 1 MiB (`1<<20`), oldest bytes truncated | `scrollbackBuf.Write` | `TestScrollbackTruncation` |
| `INV-CLIENT-SINGLETON-KICK` | At most one WS client per session; a new attach displaces the previous one | `Session.SetClient` | `TestSetClientKicksPrior`, `TestWSClientDisplacement` |
| `INV-CLEARCLIENT-OWNERSHIP` | A detaching client clears session state only if it is still the current owner | `Session.ClearClient` | `TestClearClientOwnershipGuard` |
| `INV-WS-SESSION-MUST-EXIST` | WS handshake to an unknown session fails 404 without upgrading | `handleWS` | `TestWSNotFound` |
| `INV-RESIZE-POSITIVE-DIMS` | Resize applied only when `cols>0 && rows>0` | `ws.go resizeDimsValid` | `TestResizeDimsValidGuard` ✓ |
| `INV-MRU-CAP` | `recentlyUsed` holds ≤ 10 IDs, newest first | `Manager.MarkUsed` | `TestMarkUsedCap10` |
| `INV-MRU-DEDUP` | A used ID is prepended once; duplicates dropped | `Manager.MarkUsed` | `TestMarkUsedDeduplication` |
| `INV-MRU-FILTER-EXISTING` | `recentlyUsed` never contains IDs absent from `presets` (on MarkUsed and on PUT) | `Manager.MarkUsed`, `putPresets` | `TestMarkUsedFiltersRemovedIDs`, `TestPutPresetsFiltersRecentlyUsed` |
| `INV-MRU-SILENT-NONEXISTENT` | Marking an unknown preset used is a silent no-op (200) | `Manager.MarkUsed`, `usePreset` | `TestMarkUsedNonExistentID`, `TestUsePresetNonExistent` |
| `INV-PRESETS-ATOMIC-WRITE` | Store persistence = temp file + rename, mode 0600 | `Manager.writeAtomic` | `TestConcurrentSave`, `TestSaveFailurePreservesOriginal`, `TestSaveLeavesNoTempResidue` ✓ |
| `INV-PRESETS-MISSING-FILE-OK` | Missing preset file at startup yields an empty store, not an error | `NewManager` | `TestNewManagerMissingFile` |
| `INV-XSS-ESCAPE-HTML` | Every user-controlled string passes `escapeHtml` before `innerHTML` insertion | `utils.js escapeHtml` + call sites | `utils.test.js › "neutralises XSS payload"` |
| `INV-NOTE-NO-EMPTY-SEND` | Send ignores whitespace-only content | `NoteEditor.sendContent` | notes.test.js › "does nothing when content is empty or whitespace" |
| `INV-NOTE-SEND-MARKS-READONLY` | Successful Send marks the tab readonly, opens a fresh tab, refocuses the terminal | `NoteEditor.sendContent` | notes.test.js › "marks the sent tab as readonly…" |
| `INV-NOTE-DELETE-READONLY-ONLY` | Delete / Delete-All act only on readonly tabs | `deleteCurrent`, `_doDeleteReadonly` | notes.test.js › readonly-guard cases |
| `INV-NOTE-ALWAYS-ONE-TAB` | The tab list is never left empty; deletion recreates a default tab | delete paths + `_load` | notes.test.js › "creates a new tab…" (both arms) |
| `INV-NOTE-STATE-RECOVERY` | Corrupt/mismatched localStorage → fresh default tab / reset `activeTabId` | `NoteEditor._load` | notes.test.js › `_load` recovery cases |
| `INV-SPLIT-CLAMP` | Terminal/editor split clamped to 15–85% of the layout | `policy.js clampSplitPct` (+ `session.js startResize`) | `policy.test.js` ✓ + e2e clamp spec |
| `INV-WS-RECONNECT-POLICY` | Reconnect ≤ 10 attempts, exponential backoff capped 10s; suppressed on ended/displaced/unloading | `policy.js reconnectDelayMs` (+ `session.js scheduleReconnect`) | `policy.test.js` ✓ + e2e reconnect spec |

## Acceptance criteria

**Contract-grade self-assessment** (bar: entities+types+ids / relationships / checkable `INV-###` / lifecycle states / schema — implementer or test can proceed without guessing):

- Entities: typed fields + id formats (UUIDv4 canonical; key derivations) ✓ — `ENTITY-SESSION`, `ENTITY-PRESET`, `ENTITY-PRESET-STORE`, `ENTITY-NOTE-TAB`.
- Relationships + lifecycle state tables (including irreversible-terminal + failure transitions) ✓ — this pass.
- Invariants: 25 × `INV-###`, each a checkable condition with named enforcement mechanism (incl. the uniqueness by-construction note) ✓; uniqueness/derived-key bars met (single-tab posture removes any concurrency advisory; tab-name derivation specified).
- Classification tags: **absent-scope** (no sensitive fields — Non-goals) — nothing to tag.
- Storage schema (in-scope `persistence-storage-schema`): presets JSON keys/mode/atomicity + localStorage key+shape ✓; no `migrations-versioning` (absent-scope).
- **Residuals:** the session-rename delta's server side is built and proven; its browser side (`CONTROL-RENAME` on both screens, `SCREEN-SESSION` name source) is built and proven, including the `JOURNEY-RENAME` end-to-end run on desktop and phone. Otherwise none — the former `INV-SESSION-NAME-MAXLEN` defect (backend guard) and the assertion-debt rows (`INV-RESIZE-POSITIVE-DIMS`, `INV-WS-RECONNECT-POLICY`, crash-atomicity proof for `INV-PRESETS-ATOMIC-WRITE`) all landed this pass with tests bound (`backend/api/guard_internal_test.go`, `frontend/js/test/policy.test.js`, `backend/preset/atomic_internal_test.go`); `Verified` remains a Delivery call.
