# Design plan

Concept: **the register** (talaan = register, ledger). People and their history, calm and readable,
with depth only where it means something: the org view and the time scrubber.

## The one memorable thing

**The time scrubber.** A thin Tide-coloured track pinned to the bottom of the org view and the profile.
Drag it (or use ←/→, PageUp/PageDown, Home = now) and the org re-flows to how it was on that date:
people who joined later fade out, people who left come back greyed, a manager change animates the
card to its old place. The date sits big and tabular above the thumb ("as of 14 Mar 2026, 09:00").
Tick marks on the track are real change events, so you can jump from change to change. Leaving
"now" tints the whole canvas edge Tide and shows "Viewing the past. Changes are off." with a
"Back to now" button: you can never edit the past by accident.

## Color

| Token | Light | Use |
|---|---|---|
| paper | #F4F6F8 | app background |
| surface | #FFFFFF | sheets, cards, inputs |
| ink | #1B2430 | text |
| muted | #5B6675 | secondary text (AA on paper and surface) |
| narra | #9A4E26 | primary actions only |
| tide | #2B6E8F | anything about time: scrubber, history, "as of" |
| danger | #B3261E | destructive actions, errors |

Dark mode mirrors the roles (paper #11161D, surface #19202A, ink #E6EAF0, muted #9AA5B4, narra
#D98A5F, tide #6FB3D2, danger #F2B8B5), each checked for AA. No cream + terracotta, no black + neon,
no gradient cards.

## Type

- Headings: Schibsted Grotesk (variable). Body: Atkinson Hyperlegible Next (variable): names, uids
  and DNs must be unambiguous (Il1, O0).
- Both self-hosted from Fontsource packages (OFL-1.1), bundled by Vite. No Google Fonts, no CDN.
- `font-variant-numeric: tabular-nums` for dates, counts and sequence numbers.
- Sentence case everywhere. No all-caps labels.

## Layout

- **Left rail.** Admin: People, Groups, Org, History, Cluster, Settings. Self-service: Me, Team, Org.
  Built from what the server says you can do, never assumed.
- **Top bar.** Search, and ⌘K / Ctrl+K command palette (shadcn Command): jump to a person, a group,
  or an action ("Change password", "Show org as of…").
- **Content.** List ↔ detail: a row opens its profile in a side sheet; the list stays put.
  The org view takes the full canvas.
- **Hierarchy through radius and elevation**, not one card style everywhere: the canvas is flat,
  org nodes are small-radius and raised slightly, the open profile sheet is the highest surface.

## Org view

- Tree from the `manager` attribute; roots are people with no manager in the visible set.
- Pan (drag, arrow keys), zoom (wheel, +/−, "fit"), expand/collapse a manager's reports
  (Enter/Space on a node; a count badge shows hidden reports).
- A node opens into the profile sheet with a shared-layout transition.
- Keyboard: tree semantics (role="tree"/"treeitem", aria-expanded); visible focus ring in Narra.
- Large orgs: load two levels and expand on demand; no layout library unless a hand layout fails
  at a few thousand nodes.

## Self-service

Me (profile, my groups, my manager and team), and **Change password**: current password, new password
twice, policy hint up front. Lockout and throttle answers say exactly what happened and when to try
again ("Too many attempts. Try again in 2 minutes."). Password fields are never echoed, stored or logged.

## Motion (Motion library)

Only where it explains something:
- a row or node opening into the profile (shared layout);
- org expand/collapse;
- the scrubber moving the org through time;
- toasts that repeat the button's verb ("Save changes" → "Changes saved").

No entrance animations on sections. `prefers-reduced-motion: reduce` turns all of it into instant
changes (Motion's `MotionConfig reducedMotion="user"`).

## Copy

Plain words: "People", "Groups", "Who reports to whom", "Change password", "As of". Errors say what
happened and how to fix it. Empty states invite the next action ("No one reports to Ana yet. Set a
manager on someone's profile.").

## Security and accessibility (required)

- Same origin at /ui; Talaan's HttpOnly + Secure + SameSite=Strict cookie; CSRF header on every write;
  only UI prefs (theme, rail collapsed) in localStorage.
- CSP: see API-NEEDS.md. No inline scripts or styles, no eval, no data: URIs (Vite `assetsInlineLimit: 0`).
- React escaping only: no `dangerouslySetInnerHTML` (lint rule). zod validates every form before sending.
- WCAG AA contrast, keyboard everywhere, visible focus, axe in Playwright on every screen.
