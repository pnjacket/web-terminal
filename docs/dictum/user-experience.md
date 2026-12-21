---
artifact: product-doc
role: concern
concern-id: user-experience
behavior: module
trigger: interactive_ui
in-scope-subaspects: [navigation-ia-contract, screen-specifications, states, user-journeys, responsive-layout]
current-rung: contract-grade
status: published
version: 0.4.0
---

# User Experience — web-terminal

> Two screens, their components, ambient/connection states, and the (thin) journey map. Triggered by `interactive_ui`.

## Purpose & Scope

Two server-routed HTML screens — `SCREEN-LANDING` (session list) and `SCREEN-SESSION` (terminal + notes/presets split) — no client router, no design system (hand-rolled vanilla DOM/CSS). This concern owns `SCREEN-*`, their component specs and state registers; the underlying `ROUTE-*` are owned by Interfaces and cross-referenced (`ROUTE-LANDING-PAGE`, `ROUTE-SESSION-PAGE`, `ROUTE-STATIC-ASSETS`).

## Non-goals / Out-of-scope

- `component-reuse-design-system-binding` — **absent** (owner decision): zero-dependency hand-rolled UI, no component library; the residual is an in-product visual-consistency rule owned by the screen specs.
- **Formal a11y conformance** — deferred (see Accessibility concern `A11Y-FORMAL-CONFORMANCE-DEFERRED`): best-effort only, no WCAG level committed.
- **Mobile-first redesign** — **absent**: the desktop-first layout has a vertical `matchMedia(≤768px)` adaptation; there is no separate mobile IA. The **mobile journey itself is in scope** (Product `REQ-MOBILE-JOURNEY`) — see `JOURNEY-MOBILE-ATTACH`.
- **Formal a11y for the terminal** (screen-reader use of a TUI) — deferred per `A11Y-FORMAL-CONFORMANCE-DEFERRED` / `A11Y-ANNOUNCE-EXCLUDED`, with the re-entry condition stated there.

## Requirements

- **REQ-MODAL-CONTRACT** — overlay surfaces are classified (none orphans): new-session modal & preset editor (modals over `SCREEN-LANDING`/`SCREEN-SESSION`), delete-confirm modal (modal), `session-ended` (ambient **layer** — reachability fact: raised by `EVT-WS-CLOSED`), preset popup (modal). **Integrity bar (input-channel-complete inertness, pointer AND keyboard): met on all four** — a shared focus trap wraps each overlay: Tab/Shift-Tab wrap within the overlay, focus is pulled back if it escapes, focus restores to the opener on close; pointer inertness via scrim. Asserted by a unit test of the focus trap and by E2E (12 Tabs stay inside the new-session modal; Esc restores focus to the New Session button).
- **REQ-DISPLACED-RECLAIM** — displaced state is **message-only by decision**; reclaim path is *reload the page* (fresh attach displaces the other client). Absent-button is intentional (`absent`); no Reclaim affordance owed.
- **REQ-NOTES-IA** — by owner decision: panel **default open** on both layouts; readonly tabs **stay visible** in the tab bar; ≥1 tab always (`INV-NOTE-ALWAYS-ONE-TAB`).
- **REQ-BACKFILL** — no "catching up" indicator during replay after reconnect — **accepted posture** (`absent`: replay is sub-second in practice; first-output heuristic restores viewport silently) — a decision, not owed work.
- **REQ-LANDING-ERROR** — landing fetch-error is a **visible recoverable error state** (error banner + Retry button), the landing instance of the `PATTERN-ERROR` read-failure rule (Architecture).

- **REQ-NAV — `NAV-IA`.** Flat two-screen IA: `/` (list) → Connect → `/session/{id}` (terminal); Kill on the list stays on the list, Kill on the session page closes the tab or goes to the list; no auth/guards (Security `SEC-TRUST-BOUNDARY`), no breadcrumbs beyond "back to list" (browser back / logo).
- **REQ-LANDING — `SCREEN-LANDING` realizes `CAP-SESSION-MGMT`, `CAP-PRESET-MGMT`.** Session table (name, status dot connected/idle, created_at desc, Connect/Kill per row); empty-state ("No active sessions"); new-session modal (text input, no `maxlength` attribute — it counts UTF-16 units, not code points; a name over 64 code points shows "Name is too long" inline; Create/Cancel, Enter/Esc); Presets button opens full-screen `LIB-PRESET-UI` editor; 5s auto-refresh. See `INV-SESSION-NAME-*`.
- **REQ-SESSION — `SCREEN-SESSION` realizes `CAP-SESSION-MGMT`, `CAP-PRESET-MGMT`, `CAP-NOTES`.** Split of terminal (`LIB-TERMINAL-ADAPTER`) | editor (`LIB-NOTE-EDITOR`); drag resizer (`INV-SPLIT-CLAMP`, mouse+touch); editor collapse toggle; status bar (name/created/last-active/state + Reconnect and Kill buttons); WS auto-reconnect (`INV-WS-RECONNECT-POLICY`); scroll-lock floating button; preset popup (recent presets → insert).
- **REQ-RENAME — `CONTROL-RENAME`, on both screens.** A session is renamed in place from its landing-page row and from the session page's status bar, with one shared control behavior (see Contracts). The new name reaches an open session tab at once (`EVT-WS-RENAMED`) and the landing list by its next refresh; available on phone/tablet layouts with the same control.
- **REQ-STATES — see state registers.** Landing: loading / empty / populated / error. Rename control (both screens): `STATE-RENAME`. Session ambient/display states: connecting / connected / **reconnecting** (backoff) / **displaced** / **session-ended (overlay)** / disconnected. Notes: editable / readonly-after-send (`INV-NOTE-SEND-MARKS-READONLY`).
- **REQ-RESPONSIVE — `RESPONSIVE-LAYOUT`.** `matchMedia('(max-width:768px)')`: terminal/editor split flips vertical; touch handlers mirrored from mouse.
- **REQ-JOURNEY — see journey register.** Journeys are the real-flow-E2E traversal spec (input to Quality `E2E-STANDARD`); deeper *why/emotional* narration: `absent` (personal tool — trait fact). **Owner-asserted**: narration stays out of scope by design.

## Open Questions

- None.

## Dependencies & Cross-references

- Calls `API-*`, subscribes `EVT-WS-*` (Interfaces). Realizes `CAP-SESSION-MGMT`, `CAP-PRESET-MGMT`, `CAP-NOTES` (Product).
- Components: `LIB-TERMINAL-ADAPTER`, `LIB-NOTE-EDITOR`, `LIB-PRESET-UI`, `LIB-UTILS` (Interfaces); Architecture `COMPONENT-FRONTEND-*`.
- States map to `INV-*` (`INV-WS-RECONNECT-POLICY`, `INV-SPLIT-CLAMP`, `INV-NOTE-*`) and `EVT-WS-DISPLACED`/`EVT-WS-CLOSED`.

## Examples / Worked scenarios

*Happy (create→attach→work→note):* covered in Product. 
*Interrupted:* laptop sleeps during a session → WS drops → status bar "Reconnecting…" with backoff (≤10 tries / ≤10s) → on success output replay catches up (first `output` treated as replay → viewport restore); after 10 fails → "Disconnected (Manual Reconnect)" + explicit Reconnect button.
*Rename from the list while the session is open:* the operator clicks the pencil next to "build" on the landing page, types "deploy", presses Enter → the row shows "deploy"; the session's open tab changes its title and status bar to "deploy" without reloading. Typing a name another session holds instead → "Name already in use" under the field, the edit stays open with the typed text.
*Displaced:* open the same session in a second tab → first tab receives `displaced` → stops reconnecting, shows displaced message (reclaim = reload page, REQ-DISPLACED-RECLAIM); second tab active.

## Design Decisions

| Decision | Rationale |
|---|---|
| Server-routed pages, no client router | Two URLs; keeps the no-build vanilla-JS constraint (`ADR-0002`). |
| Notes/presets as right-panel over the terminal, not separate screens | They are per-session workflow aids tightly coupled to the terminal; keep one context. |
| Rename by pencil button, not by clicking the name | On the landing page the name sits next to the Connect action; a separate button keeps both targets unambiguous and keyboard-reachable on both screens. |
| Leaving the rename field saves | Matches common inline editors; Escape is the explicit way out, so an accidental blur never discards typing. |
| Explicit Reconnect affordance + auto-reconnect with capped backoff | Live WS is flaky on networks; bound retries prevent a runaway reconnect storm. |

## Contracts

Screens:

- `SCREEN-LANDING` — route `/` (`ROUTE-LANDING-PAGE`); guard: none (enabling condition: always; `SEC-TRUST-BOUNDARY` network perimeter). Realizes `CAP-SESSION-MGMT` (calls `API-LIST-SESSIONS`/`API-CREATE-SESSION`/`API-KILL-SESSION`) + `CAP-PRESET-MGMT` (`API-*-PRESETS` via `LIB-PRESET-UI`). Required states: `STATE-LANDING`. **Interactive controls (default/empty-input states):** name input (default empty; **empty submit → inline "required" error, modal stays open**; over 64 code points → inline "Name is too long", modal stays open (no `maxlength` attribute); Enter submits, Esc closes), Create (disabled-path = error copy inline), Cancel, per-row Connect (navigation), per-row Rename (`CONTROL-RENAME`; calls `API-RENAME-SESSION`), per-row Kill (calls `API-KILL-SESSION` at once, with no confirmation, then reloads the list; `[REVISIT]` no confirmation and no undo — one accidental activation ends the session and its shell), Presets button (opens preset-editor modal). Auto-refresh 5 s (client-local ambient: silent list swap; failure → REQ-LANDING-ERROR banner; a row whose rename is `editing`/`saving`/`error` keeps its field and typed text across a refresh, other rows update; a row whose session vanished is removed even if editing).
- `SCREEN-SESSION` — route `/session/{id}` (`ROUTE-SESSION-PAGE`); **enabling condition: `{id}` exists server-side** (unknown id → the WebSocket handshake is refused, `ERR-SESSION-NOT-FOUND`, and the terminal shows no session); realizes `CAP-SESSION-MGMT` (`API-WS-SESSION` + `EVT-WS-*`, `API-LIST-SESSIONS`, `API-RENAME-SESSION`, `API-KILL-SESSION`), `CAP-NOTES` (`LIB-NOTE-EDITOR`), `CAP-PRESET-MGMT` (`LIB-PRESET-UI`). Required states: `STATE-SESSION-CONNECTION`, `STATE-NOTES`. **Interactive controls (default/empty-input states):** terminal (input live only when connected; keystrokes buffered nowhere — disconnect drops input), Reconnect button (visible in reconnecting/disconnected), scroll-lock toggle (default unlocked), split resizer (drag; default ~50%, clamps `INV-SPLIT-CLAMP`), editor collapse toggle (default **open**, REQ-NOTES-IA), note tabs (create/switch/delete; delete of readonly tabs → confirm modal; ≥1 tab invariant), note textarea (default empty; **blank/whitespace-only Send → silent no-op**), Send (flips readonly), Copy, Export (`OUT-NOTES-EXPORT`), preset popup item click → insert-at-cursor. Status-bar Rename (`CONTROL-RENAME`; calls `API-RENAME-SESSION`). Status-bar Kill — deletes the session at once, with no confirmation (calls `API-KILL-SESSION`), then closes the tab; where the browser refuses to close a tab the page did not open, the page goes to the list (`ROUTE-LANDING-PAGE`) after 200 ms. A failed delete is not reported: on an error response the tab closes or navigates all the same; if the request cannot be sent at all, the page stays as it is. Present whenever the status bar is, in every connection state. `[REVISIT]` no confirmation and no undo — one accidental activation ends the session and its shell. **Name source:** the page reads its session's name from `API-LIST-SESSIONS` each time its WebSocket opens (first attach and every re-attach, read after the socket is open so a rename in between is not missed), and applies `EVT-WS-RENAMED` on arrival, as does its periodic status refresh — whichever is applied last wins (a list read that predates a `renamed` frame is corrected by the next refresh); each updates the document title, the status-bar name and the notes-export name; if a rename editor is open at that moment, the underlying name updates but the field and its typed text are left alone.
- Modal-surface classification: see REQ-MODAL-CONTRACT (all four overlays classified; `session-ended` = ambient layer triggered by `EVT-WS-CLOSED`).

Shared control:

- `CONTROL-RENAME` — a pencil icon button beside the session name (landing row; session status bar), named "Rename session" for assistive tech. While the field is open the pencil is hidden; it is otherwise always available, including while the session page is reconnecting, disconnected or displaced (renaming uses the HTTP API, not the socket). Activating it swaps the name for a text field pre-filled with the current name, text selected, focus in the field. No `maxlength` attribute; the client checks the same trim and code-point count as the server before sending (`INV-SESSION-NAME-MAXLEN` stays authoritative). The field's value is set as a DOM property, never through HTML markup (`INV-XSS-ESCAPE-HTML`). If the name changes elsewhere while the field is open (list refresh or `EVT-WS-RENAMED`), the field and its typed text stay as they are, and Escape restores the latest name. **Save** = Enter, or the field losing focus — after an error, losing focus saves again only if the text differs from the text at the moment of that error; if it is the same, no request is sent and the field stays open showing that error again. **Cancel** = Escape: restore the name, no request, focus back on the pencil button. A save whose trimmed value equals the current name closes the field without a request. A save sends `API-RENAME-SESSION`; on 200 the field closes showing the server's name. Focus returns to the pencil button only when the save or cancel came from Enter or Escape (focus still in the field); a save on losing focus leaves focus where the user put it. Errors keep the field open with the typed text and show inline copy under it: empty after trimming → "Name is required" (no request sent); over 64 code points → "Name is too long" (no request sent); 400 → "Name is required" / "Name is too long" (decided client-side by the same trim and code-point count; a 400 the client check did not predict → "Couldn't rename — try again"); 409 → "Name already in use"; 404 → "Session no longer exists" (landing: the row leaves on the next refresh; session page: the page enters its session-ended state directly and stops reconnecting, whether or not the socket is up); network or 5xx failure → "Couldn't rename — try again". Layout: the field and its error sit in place of the name; where the host is a fixed-height bar (the session page's status bar, on every viewport), the bar grows to a second line while the field is open, holding the full-width field and the error text, and returns to one line on save or cancel; the terminal re-fits to the space left each time (sending `EVT-WS-RESIZE` when attached). Touch: the same button and field; the on-screen keyboard's Enter/Done saves, tapping away saves. Results are not announced to screen readers (`A11Y-ANNOUNCE-EXCLUDED`).

Navigation & layout:

- `NAV-IA` — flat 2-node graph `/ ↔ /session/{id}`; no guards; `ROUTE-*` (Interfaces) provide the URL surface.
- `RESPONSIVE-LAYOUT` — ≤768px vertical split; `INV-SPLIT-CLAMP` bounds the draggable divider 15–85%.

State register (display + ambient/live):

- `STATE-LANDING` — loading / empty / populated / fetch-error. fetch-error is a **visible recoverable state** (error banner + Retry button, REQ-LANDING-ERROR; Retry recovers once the list read succeeds).
- `STATE-SESSION-CONNECTION` — connecting / connected / reconnecting (attempt n≤10, backoff) / disconnected-manual / displaced / session-ended (overlay, `EVT-WS-CLOSED`). Backfill indicator: `absent` by acceptance (REQ-BACKFILL). Ambient-register externals — presence / typing / unread dividers: `absent` (single-operator, trait fact); server-pushed error frames: `absent` (no `EVT-*-ERROR` in the frame set — failures surface as socket close / `EVT-WS-CLOSED`).
- `STATE-RENAME` — per control instance: idle (name shown, pencil enabled) / editing (field open) / saving (request in flight; field read-only, further saves and Escape ignored) / error (field open, inline message; editing again clears it) → idle on success or Escape.
- `STATE-NOTES` — editable / readonly (post-send, `INV-NOTE-SEND-MARKS-READONLY`) / always≥1-tab (`INV-NOTE-ALWAYS-ONE-TAB`).

Journeys (E2E traversal spec; narration `absent` per REQ-JOURNEY):

- `JOURNEY-ATTACH-WORK` — list → create/reuse → connect → type → optionally preset-insert → note-draft → Send-to-terminal → kill. Primary path; realized desktop journey.
- `JOURNEY-REATTACH` — reopen later / auto-reconnect / handle displacement; **reclaim = reload the page** (REQ-DISPLACED-RECLAIM).
- `JOURNEY-RENAME` — list → rename a session from its row → connect → see the new name as the tab title → rename again from the status bar → back to the list, which shows the latest name; with the session open in another tab, a rename from the list retitles that tab without a reload; a duplicate or empty name shows its error and the edit stays open; Escape cancels. Driven by the E2E battery on desktop and on the phone viewport (`REQ-MOBILE-JOURNEY`; 390×844, by touch: tapping away saves).
- `JOURNEY-MOBILE-ATTACH` — secondary journey (Product `REQ-MOBILE-JOURNEY`): phone viewport → list → connect → observe output → minimal input. Driven by the E2E battery's phone project (390×844, touch).

## Acceptance criteria

**Contract-grade self-assessment** (bar: per-screen route+nav-wiring+guard/enabling-condition+CAP+interface surface+required states+enumerated controls w/ default/empty states + ambient register + modal integrity + journey placement):

- Both `SCREEN-*`: route, enabling condition, realizes-CAP, called `API-*`/`EVT-*`, state registers, full control list with default/empty-input behaviors ✓ (each control row observable; E2E-STANDARD battery is its operational twin).
- Ambient register: server-pushed (connection) enumerated; presence/typing/unread + error frames given explicit `absent` dispositions (no silent omissions); client-local ambient (auto-refresh, replay-backfill) dispositioned ✓.
- Overlays classified (modals/layer); modal integrity bar (REQ-MODAL-CONTRACT) met: the focus trap wraps all four overlays (landing modal, preset editor, preset popup, notes delete-confirm), with unit and E2E assertions (Tab containment, Esc restore-to-opener) ✓.
- Journeys: 4 rows incl. mobile; each is driven by the E2E battery (`JOURNEY-MOBILE-ATTACH` in the phone project, `JOURNEY-RENAME` in both, the others on desktop) ✓.
- Component-reuse rule: `absent` library → in-product consistency rule held by screen specs ✓.
- **Residuals:** none; `Verified` is gated by Quality/Delivery, not claimed here.
