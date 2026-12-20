---
artifact: product-doc
role: concern
concern-id: accessibility-and-internationalization
behavior: module
trigger: interactive_ui (a11y); i18n trait not fired (single-locale)
in-scope-subaspects: []   # derived readout of the manifest: all published keys scoped out (a11y-conformance deferred, i18n absent) — fully-scoped-out residual assertion (Part 9)
current-rung: contract-grade
status: published
version: 0.4.0
---

# Accessibility & Internationalization — web-terminal

> a11y is best-effort only, no formal WCAG level (interview-confirmed); i18n is entirely out of scope (single-locale English UI). Triggered by `interactive_ui`.

## Purpose & Scope

A browser UI with an interactive terminal, modals, a draggable splitter, and a code/markdown editor. This concern records the honest a11y posture and the one deferred commitment. **i18n is fully scoped out** — the UI is English-only with hard-coded strings; there is no locale/multi-translation subject.

## Non-goals / Out-of-scope

- `string-externalization`, `locale-formats`, `rtl-support`, `pluralization`, `translation-process` — all **absent**: single-locale English UI, no i18n machinery exists or is planned (trait `multi_locale: false`). No externalized string catalogs, no locale-aware date/number formatting beyond JS defaults (`formatRelative` uses the runtime locale implicitly — **owner-asserted**: acceptable for English-only operation).
- `a11y-conformance` (formal WCAG level) — **deferred** (interview-confirmed): see `A11Y-FORMAL-CONFORMANCE-DEFERRED`. Best-effort hygiene is present; no conformance level is claimed or tested.
- **Accessible-announcement contract** (live-region facet of `a11y-conformance`) — **excluded by decision** (DocLevelup, operator: "we will not have it — that is the decision"): the live-updating UI (WS output/status) will not carry an ARIA live-region contract. Recorded as `deferred` per Part 9 (the subject genuinely exists); re-entry condition: a real screen-reader need or sharing the tool beyond the operator. **Not an open `[GAP]` — a settled stance** (`A11Y-ANNOUNCE-EXCLUDED`).
- **Hygiene fixes beyond current code** (`aria-label`/`roles`, focus-visible outlines, keyboard-operable resizer/tabs) — **excluded by decision** (DocLevelup, same stance): finer facets under the `a11y-conformance` key (Part 9 line: facets are prose, not scope entries); verified current state is recorded under `A11Y-KEYBOARD-BESTEFFORT`, no fix is owed.

## Requirements

- **REQ-A11Y-POSTURE — `A11Y-FORMAL-CONFORMANCE-DEFERRED`.** Committed bar = best-effort hygiene, **no WCAG level** promised. Any a11y work is opportunistic, not conformance-driven. Re-entry note: *if the tool is ever shared beyond the operator or an accessibility need arises, choosing + meeting a WCAG level re-enters as ordinary demand.*
- **REQ-A11Y-KEYBOARD — `A11Y-KEYBOARD-BESTEFFORT`.** Core flows keyboard-operable *where the library provides it*: modal supports Enter(create)/Escape(cancel); the terminal receives keystrokes natively. **Code-verified (DocLevelup pass):** `lang="en"` present on both screens; **zero** `aria-label`/`role` attributes in the built screens (the specified rename button adds one accessible name when built — `A11Y-RENAME`; the no-fixes stance covers retrofitting existing controls, not giving a new icon-only control a name), no focus-visible styling, split-resizer and notes tabs are mouse-only. These absences are the *recorded state*, and per the scope decision above no fixes are owed.
- **REQ-A11Y-ANNOUNCE — `A11Y-ANNOUNCE-EXCLUDED`.** Decision, not gap: the live-updating UI will **not** carry an accessible-announcement (ARIA live-region) contract (see Non-goals). A screen-reader user is therefore not told when output/status updates — an accepted consequence of the personal-tool posture, with a stated re-entry condition.
- **REQ-A11Y-CONTRAST — `A11Y-CONTRAST-UNVERIFIED`.** Colors (xterm theme + stylesheet) are not checked against any contrast ratio. **Stated unknown**: no check is owed and none has run — no assertion either way (consistent with the excluded-fixes stance).
- **REQ-I18N — none in scope** (see Non-goals).

## Open Questions

- None open. Terminal-content a11y: subsumed by the two exclusion decisions + the deferred formal level. Hygiene items: decided out (Non-goals).

## Dependencies & Cross-references

- Applies to `SCREEN-LANDING`, `SCREEN-SESSION` (UX) and their components (`LIB-TERMINAL-ADAPTER`, `LIB-NOTE-EDITOR`, `LIB-PRESET-UI`).
- `A11Y-ANNOUNCE-EXCLUDED` concerns `EVT-WS-*`-driven DOM updates (Interfaces) and `STATE-SESSION-CONNECTION` (UX).
- Modal/keyboard surface realizes the `SCREEN-LANDING` create-modal (UX).

## Examples / Worked scenarios

*Screen-reader on a live session:* output streams into xterm's buffer; a status change ("Reconnecting…") mutates a `<div>`; **nothing announces it** (`A11Y-ANNOUNCE-EXCLUDED` — settled stance, not an oversight) except whatever xterm exposes on its own. A preset inserted or a `closed` overlay appearing is likewise silent.

## Design Decisions

| Decision | Rationale |
|---|---|
| No formal WCAG commitment | Personal single-operator tool; interview-confirmed the effort/priority is best-effort only. |
| No i18n | Single-locale context; the machinery would be pure overhead. |

## Contracts

- `A11Y-FORMAL-CONFORMANCE-DEFERRED` — the scope decision itself: best-effort a11y, **no WCAG level claimed**; deferred to re-entry on shared-use/accessibility need. Governs this concern's calibration.
- `A11Y-KEYBOARD-BESTEFFORT` — best-effort keyboard operability: create-modal Enter/Escape; native terminal keystrokes; mouse-oriented resizer/tabs **excluded by the hygiene stance** (no fix owed; per-screen detail in `A11Y-LANDING`/`A11Y-SESSION`).
- `A11Y-ANNOUNCE-EXCLUDED` — **scope decision** (operator, DocLevelup): no accessible-announcement contract for the live-updating UI; `deferred` per Part 9 with re-entry condition (screen-reader need / sharing beyond operator).
- `A11Y-CONTRAST-UNVERIFIED` — **documented unknown**: color contrast not checked against any ratio; `n/a` row by stance (no check owed or run — honest unknown, not debt).

a11y contracts per `SCREEN-###` — the conformance claim here is **"no level claimed" expressed as `deferred`, with every facet stated as an auditable assertion and each shortfall *traced* to its owning scope-out** (spec: a claim's value is enumerable exceptions, not exceptionlessness):

- `A11Y-LANDING` (`SCREEN-LANDING`) — keyboard: create-modal **Enter submits / Esc closes, focus lands in the name input at open** (`landing.js:82 (trapFocus initial focus, `utils.js`)`; state-entry placement, synchronous-enabling — no async-settle race applicable); rows are real links/buttons (Tab-reachable defaults). Semantics: no `aria-label`/`role` apart from the rename button's accessible name (`A11Y-RENAME`); other absences traced to the hygiene-exclusion stance. Live-updates: 5 s list swap silent — traced to `A11Y-ANNOUNCE-EXCLUDED`. Contrast: `A11Y-CONTRAST-UNVERIFIED` (`n/a` row). Modal refinement (re-audit after the landed `REQ-MODAL-CONTRACT` fix): initial focus lands via `trapFocus`, Esc restores to opener — ordering *within* the modal is a11y-owned, inertness is UX's (`trapFocus` satisfies the observable "Tab never reaches outside the open layer", e2e-proven); no further a11y obligation open.
- `A11Y-SESSION` (`SCREEN-SESSION`) — keyboard: terminal keystrokes native (xterm), Enter/Ctrl work through it; **split resizer + notes tab bar mouse-only** (exception traced to hygiene exclusion; note: keyboard-inertness fix (UX) will change Tab traversal order — this row's keyboard claims re-audited with that slice). Live-updates (output stream, status bar, displaced/ended overlays): silent by `A11Y-ANNOUNCE-EXCLUDED`; per-burst churn (terminal output) would be a named exclusion *if* the contract ever re-enters — pre-answered for the re-entry. Contrast: `n/a` row as above. Editor: CodeMirror provides its own keyboard surface (library-internal, asserted as fact).
- `A11Y-RENAME` (`CONTROL-RENAME`, both screens) — the pencil is a native button, Tab-reachable, with the accessible name "Rename session" (icon-only, so the name is required). Keyboard: Enter/Space opens the field with focus in it and the text selected; Enter saves, Escape cancels; after a save or cancel by Enter/Escape focus returns to the pencil button (a save on losing focus leaves focus where the user moved it). The inline error text is associated with the field (described-by) so it is read when the field has focus. Rename success and errors are **not announced** — traced to `A11Y-ANNOUNCE-EXCLUDED`. Contrast: `n/a` row (`A11Y-CONTRAST-UNVERIFIED`).
- `A11Y-FORMAL-CONFORMANCE-DEFERRED` — umbrella scope decision (unchanged): governs both rows; re-entry mints per-screen WCAG exception tables then.

## Acceptance criteria

**Contract-grade self-assessment** (bar scoped to the live sub-trigger; i18n fully out with keys accounted):

- Per-`SCREEN-###` `A11Y-###` rows exist with per-facet assertions **auditable against the DOM** (focus behavior observable, attribute absences greppable, silent-update rows named with their trigger provenance) ✓.
- Every shortfall **traced** to its owning scope-out (hygiene exclusions, announce exclusion, UX modal slice) — no untraced silent shortfalls ✓.
- Focus-placement rule states its binding moment (state-entry; no async-enabling-state race exists) ✓; sibling-collision rule applied (UX observable owns the bar; a11y delegates mechanism) ✓.
- Announcement contract: settled exclusion (decision + Part 9 kind + re-entry + pre-answered churn exclusion) ✓.
- **Residuals:** the rows' re-audit trigger riding the UX inertness fix (recorded in-row); `A11Y-RENAME`'s assertions (accessible name, error description, focus return) owe checks in Quality's rename rows; otherwise `Verified` = a11y checks would enter Quality only at conformance re-entry.
