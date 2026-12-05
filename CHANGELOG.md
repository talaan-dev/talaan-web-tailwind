# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses
[Semantic Versioning](https://semver.org/). It is versioned independently of Talaan;
Talaan's Helm chart pins a compatible release by tag and digest (`web.uiImage`, planned for
chart 0.7.0 with Talaan 0.6.0).

## [Unreleased]

## [0.2.1] - 2026-12-05

### Changed

- The must-change hint in the password reset dialog no longer says SSSD lets the person in without
  asking: from Talaan 0.7.0, SSSD sign-ins ask for a new password too (#48).

## [0.2.0] - 2026-12-04

### Fixed (accessibility)

- Filtering People tells screen readers how many people match, once typing pauses.
- When a "too many attempts" wait on Change password ends, the form unlocks by itself and screen
  readers hear "You can try again now."
- The search palette's hidden "Search" heading and description no longer sit in every page while
  the palette is closed; they now name and describe the open palette only.
- The Cluster table reads "Member 1 (answered this page)" with a space.
- The Cluster page's 10-second refresh can be paused and resumed, and a failed refresh keeps the
  last status on screen with "Couldn't refresh" and a Try again button.
- Each "Show org as of this" link on History has its own name for screen readers
  ("… (change #12)").
- The scrubber's keyboard tip shows on small screens too.
- The search button shows ⌘ K on a Mac, and the shortcut is exposed as a shortcut
  (`aria-keyshortcuts`) instead of being read as part of the button's name.
- The theme button says what pressing it does ("Theme: system. Switch to light").
- Copying a new temporary password after an admin reset is announced ("Copied to the clipboard.").
- The org chart's time scrubber marks changes still ahead at 3:1 contrast, and the slider tells
  screen readers which change it is on ("Change 5 of 24, …").
- On phones, the bottom navigation bar now comes after the page in keyboard and screen-reader
  order too, not only on screen. A navigation link that has focus keeps it when the window
  crosses between the phone and wide layouts.
- The Cluster page has a status region that announces "No leader right now" when the cluster
  loses its leader while the page is open.
- The org chart can be moved with buttons instead of dragging, "Fit the whole org" fits larger
  orgs (it can now zoom out to 10%), and two fingers pinch-zoom it on touch screens.

### Known limitations

- These fixes are checked with automated browser tests (focus, accessibility-tree snapshots,
  computed contrast, simulated touch). No screen-reader pass (NVDA, VoiceOver) and no test on a
  real phone have been done yet.

## [0.1.1] - 2026-12-04

### Changed

- Org chart keys follow the standard tree pattern: ↓/↑ move to the next/previous person shown,
  → shows someone's reports (or moves to the first one), ← hides them (or moves to the manager),
  Home/End go to the first/last person. Before, ↑ went to the manager, ↓ to the first report and
  ←/→ between colleagues.

### Fixed (accessibility)

- The org chart's time scrubber keeps keyboard focus at the first and last change, and
  "Back to now" moves focus to the slider.
- In Windows high-contrast (forced colours) mode, the focused control gets a visible outline.
- The org chart's focus ring, its connecting lines and input borders reach 3:1 contrast in
  light and dark themes.
- After a page change, keyboard focus moves to the new page's heading; a failed sign-in or a
  busy button keeps focus where it was, instead of dropping it.
- Every page has its own browser title ("Org · Talaan", "Sign in · Talaan", …).
- When a session ends, the sign-in page says "Your session has ended. Sign in again." (only
  after a session that worked, not on a first visit).
- Sign-in errors are tied to the field they're about (`aria-invalid`, `aria-describedby`), and a
  missing field gets the focus.
- Change password lists every problem above the form, each linked to its field, and puts the
  cursor on the first one; a rejected admin reset puts it back in the password field.
- The password checklist tells screen readers "N of M rules met" once typing pauses, on both the
  change-password page and the admin reset.

### Known limitations

- These fixes are checked with automated browser tests (focus, accessibility-tree attributes,
  computed contrast). No screen-reader pass (NVDA, VoiceOver) has been done yet.

## [0.1.0] - 2026-12-04

### Added

- The modern web UI, served by Talaan at `/ui` (Talaan 0.6.0 or later); a mock mode runs it
  without a server for development:
  - Org view ("Who reports to whom") built from the `manager` attribute: pan, zoom, fit,
    expand and collapse, and full keyboard navigation (tree semantics).
  - Time scrubber: shows the org as of any change in the log. People who joined later disappear,
    people who have since left are marked, and the URL keeps the point in time (`?asOf=`).
    Previous and next change buttons step through the log one change at a time.
    The scrubber is for directory managers and the configured admin, who may read the change
    feed; everyone else sees the org as it is now (time travel for everyone is planned for 0.7.0).
  - Profile side sheet: details, manager, direct reports, groups and the person's history.
  - People list with a filter, a History page, and a Me page with your team.
  - The menu follows the server's rule: directory managers see History and the admin parts of
    People and Groups; only the configured admin sees Cluster.
  - Groups page: every group (groupOfNames, groupOfUniqueNames and posixGroup) with its member
    count and description; pick one to see its members.
  - Cluster page (admins), from the answering member's Raft status: leader, term, changes applied
    on that member, and each member's addresses and role as leader, voter or learner (derived from
    the leader and voter list; Raft reports no other per-member state). Refreshed every 10 seconds,
    with a clear state for a server that runs on its own.
  - Change password: current password required, live policy checklist, and clear
    wrong-password and too-many-attempts messages (lockout is reported as throttling, so the
    UI never reveals whether an account is locked).
  - Command palette (Ctrl K / ⌘K) for people and actions.
  - Light and dark themes (follows the system by default) and reduced-motion support: with
    reduced motion on, sheets, dialogs, transitions and the org's moving lines are instant.
  - Every screen says when it is loading, explains a failed load with a "Try again" button, and
    has an empty state that says what to do next.
  - A page outside your access (typed in or from a link) says "This page isn't available to you"
    without loading anything from the server.
- Mock API shaped like Talaan's JSON (`docs/API-NEEDS.md`).
- API client for Talaan's `/ui/api`: same-origin credentials, the CSRF token on every write,
  problem+json errors typed by `type`, requests cancelled when you leave a page, and a sign-in
  redirect that only returns to paths under `/ui/`. Writes are never retried, except once after a
  403 `csrf` refusal, which the server guarantees was not applied; reads retry once on network or
  5xx errors. The CSRF token follows the session cookie and is picked up again after sign-in and
  after a password change. A contract test keeps the client and `docs/API-NEEDS.md` in step.
- Sign-in page and sign out. Signing out ends the session in this browser.
- Must change at next login (with Talaan 0.6.0): resetting someone's password offers "Make
  <name> choose a new password at the next sign-in", unchecked, shown only when the server
  supports it, with a hint about Linux sign-in. A person whose password was reset that way lands
  on "Choose a new password to continue" right after signing in, and the rest of the UI opens
  once they've changed it.
- Reset someone else's password from their profile, if the access rules allow you to (admins, or
  a delegated helpdesk): a confirm step naming the person, a generated (or typed) temporary
  password checked against the live policy, shown once with a Copy button and never kept.
- Development proxy: `VITE_API=http npm run dev` forwards `/ui/api` to `TALAAN_URL`.
- Container image for Talaan's chart: static files only, non-root (65532), linux/amd64 and
  linux/arm64, published from `v*` tags with an SBOM and a build provenance attestation.
  Pull requests build and run it but never publish it.
  It copies files, never symlinks (a link is resolved inside the image), so nothing in the
  served volume can point at Talaan's own files.
- CI actions are pinned by commit SHA.
- Real-server end-to-end tests: CI starts Talaan, seeds a demo directory with history over LDAP
  (`e2e/seed`, reusable by other Talaan tests) and runs the UI against it when the Talaan image
  serves `/ui/api` (Talaan 0.6.0 or later); with an older image it seeds, probes and skips.
- Tests: unit (Vitest) and end-to-end (Playwright) with axe accessibility checks and a strict-CSP
  test server.
- CI: `npm ci --ignore-scripts`, `npm audit` (fails on high), lint, unit and e2e tests, build.
- Docs: design plan (`docs/DESIGN.md`) and API needs (`docs/API-NEEDS.md`).

[Unreleased]: https://github.com/talaan-dev/talaan-web-tailwind/compare/v0.2.1...HEAD
[0.2.1]: https://github.com/talaan-dev/talaan-web-tailwind/compare/v0.2.0...v0.2.1
[0.2.0]: https://github.com/talaan-dev/talaan-web-tailwind/compare/v0.1.1...v0.2.0
[0.1.1]: https://github.com/talaan-dev/talaan-web-tailwind/compare/v0.1.0...v0.1.1
[0.1.0]: https://github.com/talaan-dev/talaan-web-tailwind/releases/tag/v0.1.0
