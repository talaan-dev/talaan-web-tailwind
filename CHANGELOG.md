# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses
[Semantic Versioning](https://semver.org/). It is versioned independently of Talaan;
the Talaan Helm chart pins a compatible release.

## [Unreleased]

### Added

- Clickable prototype on mock data (no server needed):
  - Org view ("Who reports to whom") built from the `manager` attribute: pan, zoom, fit,
    expand and collapse, and full keyboard navigation (tree semantics).
  - Time scrubber: shows the org as of any change in the log. People who joined later disappear,
    people who have since left are marked, and the URL keeps the point in time (`?asOf=`).
  - Profile side sheet: details, manager, direct reports, groups and the person's history.
  - People list with a filter, a History page, and a Me page with your team.
  - Change password: current password required, live policy checklist, and clear
    wrong-password, throttle and lockout messages.
  - Command palette (Ctrl K / ⌘K) for people and actions.
  - Light and dark themes (follows the system by default) and reduced-motion support.
- Mock API shaped like Talaan's JSON (`docs/API-NEEDS.md`).
- Tests: unit (Vitest) and end-to-end (Playwright) with axe accessibility checks and a strict-CSP
  test server.
- CI: `npm ci --ignore-scripts`, `npm audit` (fails on high), lint, unit and e2e tests, build.
- Docs: design plan (`docs/DESIGN.md`) and API needs (`docs/API-NEEDS.md`).
