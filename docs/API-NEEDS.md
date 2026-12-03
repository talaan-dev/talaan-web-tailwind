# API needs (for Franco and Carl)

## Decided (Kyle, 2026-11-30)

- JSON for the browser lives under `/ui/api/*`, on talaan-web's session, CSRF and ACL. Carl owns it;
  Franco adds the core hooks. `/api/v1` stays token/Basic, and **the session cookie is never accepted
  on `/api/v1`**, with a test that proves it.
- `/ui/api` errors are problem+json only: no HTML, no stack traces.
- 0.5.1 security fix: changing your own password requires the current one (a wrong one counts toward
  lockout; your other sessions are invalidated). `/ui/api/password` follows the same rule; admin
  resets are separate and audited.
- The scroll lock stays. Talaan injects a per-response CSP style nonce (see below). No `'unsafe-inline'`.
- With `ui = "tailwind"`, talaan-web runs in an "api only" mode (only `/ui/api` is mounted). That's Carl's call.
- Franco's core (talaan-core#11): `Directory::rights(who, dn) -> {read: All|Only|Nothing, write: All{except}|Only|Nothing,
  add, delete, change_own_password, reset_password}`; `write` never claims more than modify() accepts;
  `Store::first()` + `Directory::timeline()` (compaction moves `first`, so the UI clamps to it);
  `manager` is already equality-indexed, and asOf uses the historical index.
- UI rules from those answers: operational attributes are never editable; `userPassword` is never
  shown in generic edit forms (password endpoints only).

## What exists today

| Need | Today | Usable from the browser? |
|---|---|---|
| Search, incl. time travel | `GET /api/v1/search?base&scope&filter&attrs&asOf` (asOf = seq or RFC 3339) | No: Bearer/Basic only |
| One entry's history | `GET /api/v1/history?dn=` | No: Bearer/Basic only |
| Change feed | `GET /api/v1/events?after&limit` | No: Bearer/Basic only |
| Users/Groups CRUD, PATCH | `/scim/v2/Users`, `/scim/v2/Groups` | No: Bearer/Basic only |
| Cluster status | `GET /raft/status` | No: cluster secret, not for browsers |
| Login, edit, password, unlock | `talaan-web` HTML forms under `/ui/*` | Cookie yes, but HTML, not JSON |
| Password change with current password | core `password_modify(.., old: Some(..), ..)` exists | talaan-web ≥ 0.4.2: HTML form, current password required; no JSON yet |

The session cookie is `talaan_session; Path=/ui; HttpOnly; SameSite=Strict` (+ `Secure` when
`secure_cookie`). Because of `Path=/ui`, the browser never sends it to `/api/v1` or `/scim`.

## Proposal: a small JSON surface under `/ui/api/*`

Keeps the cookie scoped to `/ui`, leaves the Bearer/Basic APIs untouched, and reuses talaan-web's
`session.rs` (signed cookie + HMAC CSRF). Every handler runs as the logged-in user, so ACLs,
lockout and throttling stay the server's job. Errors: RFC 9457 problem+json like `/api/v1`.
Writes require `X-CSRF-Token` and a same-origin `Origin`/`Sec-Fetch-Site` check.

| Method + path | Purpose | Notes |
|---|---|---|
| `POST /ui/api/session` `{username,password}` | log in | sets the cookie; answers `200 {csrf}` (see CSRF token rotation); errors per the table below; the answer also carries `must_change_password` (core#27): when true the UI goes straight to Change password |
| `DELETE /ui/api/session` | log out | clears the cookie |
| `GET /ui/api/me` | whoami + capabilities | `{dn, attributes, csrf, can: {admin, configured_admin, sections[], write}}`, plus `features` when the server supports them. `can.admin` is true for a directory manager (admin views); `can.configured_admin` only for the configured admin, and gates Cluster, unlock, disable, backup and config (never `can.admin`). `sections` follow the "Who is an admin" rule below. While a reset's "must change" is pending: `must_change_password: true`, sections `["me"]`, write `"nothing"`, and attributes limited to `uid`, `cn`, `mail` (for the checklist) |
| `GET /ui/api/search?…&asOf=` | same as /api/v1/search | org tree = `(manager=*)` + people, `attrs=cn,title,manager,mail,…` |
| `GET /ui/api/history?dn=` | same as /api/v1/history | the per-person timeline |
| `GET /ui/api/events?after&limit` | same as /api/v1/events | History page and scrubber tick marks; directory managers and the configured admin |
| `GET /ui/api/timeline` | scrubber bounds | `{first:{seq,time}, head:{seq,time}}` |
| `PATCH /ui/api/entry?dn=` `[{op,attr,values}]` | modify | add/replace/delete, as the user |
| `POST /ui/api/password` `{current,new}` | self-service change | `password_modify(old: Some(current))`; errors per the table below |
| `GET /ui/api/password/policy` | live rules in the form | `{min_length, max_length, require_classes, forbid_uid}` from core's `password_policy()` (defaults 8 / 1024 / 0 / false). Lengths count characters (Unicode scalar values), no normalisation. `require_classes`: how many of ASCII lower, upper, digit, other. `forbid_uid`: no `uid`, `cn` or `mail` local part (each whole value, case-insensitive, only values of 3+ characters) inside the password. It applies to resets too. The server still enforces (422 `password-policy` naming the failed rule) |
| `POST /ui/api/password/reset` `{dn,new,must_change?}` | reset someone's password | allowed by the ACL, not only for admins (a delegated helpdesk can reset): the same rule as `rights().reset_password`. Audited; answers `204`; ends the person's sessions (password stamp). `must_change` is sent only when `/me` advertises `features.must_change_at_next_login` (planned for 0.6.0) |
| `GET /ui/api/rights?dn=` | what you may do to one entry | core's `Directory::rights(who, dn)`: `{read, write, add, delete, change_own_password, reset_password}`. `read` is `"all"`, `"nothing"` or `{"only": [attrs]}`; `write` is `"nothing"`, `{"only": [attrs]}` or `{"all_except": [attrs]}` and already leaves out server-kept attributes. Names are lowercased. The profile shows **Reset password** only when `reset_password` is true. Runs as the signed-in user, never as admin, and answers the same way for a DN that doesn't exist, so it can't be used to probe which entries exist (Patrick) |
| `POST /ui/api/unlock` `{dn}` | unlock an account | configured admin only (403 `forbidden` for everyone else, managers included); the modern UI has no Unlock control yet |
| `GET /ui/api/cluster` | admin cluster status | talaan-raft's `Status` JSON, configured admin only (checked on the server; 403 `forbidden` for directory managers); a single server answers 404 `urn:talaan:problem:not-clustered`. Strip userinfo (`user:pass@`) from member URLs before sending them, or refuse such URLs in config (Patrick) |
| `GET /ui/api/search?filter=(\|(objectClass=groupOfNames)(objectClass=groupOfUniqueNames)(objectClass=posixGroup))&attrs=cn,description,member,uniqueMember,memberUid` | Groups page | no new endpoint: the same search, all three group kinds core knows |

`/me`'s `can.write` comes from `Directory::rights` (see Decided). The UI hides controls from it;
the server still enforces.

**Nice to have (later):** per-member health on `/ui/api/cluster` (reachable, last contact, how far
behind the leader). Raft `Status` is one member's view and has none of that, so the Cluster page
shows roles and addresses only and says so.

**JSON shapes:** entries are `entry_json` (`{dn, attributes: {name: [values]}}`) everywhere,
including the `entry` inside `/history` and `/events` items (`{seq, at_ms, actor, dn, kind, entry}`,
`kind` lowercase). Core's own `Entry` serde shape must not leak into `/ui/api`.

**CSRF token rotation:** the token is derived from the session cookie, so it changes whenever the
cookie is reissued: after sign-in and after your own password change. Decided (Carl): `POST
/ui/api/session` and `POST /ui/api/password` answer `200 {"csrf": "<new token>"}`; the token is
`HMAC(secret, "csrf:" + cookie)`. The client also copes with `204` by reading `/me` again. A write
refused with 403 `csrf` was not applied, so the client refreshes the token once and retries once
(Patrick).

**Drift check:** this repo's `src/api/contract.test.ts` fails if the client's endpoints or problem
types and this document disagree. Change both together.

### Who is an admin (Kyle, 2026-12-01; core 0.4.6)

| Who | Sections in `/me` | Can also |
|---|---|---|
| Everyone signed in | `me`, `org` (and People/Groups data as their read rules allow) | change their own password |
| **Directory manager**: read and write every attribute of every suffix by the access rules (`is_directory_manager`, worked out per request, never stored) | `people`, `groups`, `org`, `history`, `me` | the change feed (History), the admin parts of People and Groups, resets that `rights()` allows |
| **Configured admin** (`Principal::Admin`: the root DN, or the API token) | the manager's, plus `cluster` before `me` | Cluster, unlock/disable (incl. SCIM `active`), backup, config, limits |

`is_directory_manager` gates read-equivalent views only (the change feed, admin views);
admin-only actions (unlock, export/backup, cluster, config, limits) check `Principal::Admin`
(Franco, from core#16). New callers in talaan-web, mcp or gateway must keep that split.

### Error contract (Patrick's review)

The UI matches on the problem `type`, never on the status alone, because a status can mean two
things (an expired session and a wrong password must not look alike).

| Situation | Status | `type` | UI does |
|---|---|---|---|
| No session, expired, or ended by a password change elsewhere | 401 | `urn:talaan:problem:no-session` | "Your session has ended. Sign in again." |
| Wrong username or password at sign-in | 401 | `urn:talaan:problem:invalid-credentials` | error above the sign-in form; never says which one was wrong |
| Missing or wrong `X-CSRF-Token`, or a cross-site `Origin` / `Sec-Fetch-Site` | 403 | `urn:talaan:problem:csrf` | refresh the token from `/me` and retry the write once. **Server guarantee: a write refused with this type was not applied** (checked before anything runs) |
| Not allowed by the access rules (e.g. a reset by a non-admin) | 403 | `urn:talaan:problem:forbidden` | "You don't have permission to do that." |
| A reset's "must change" is pending: everything but `/me`, the policy, `POST /password` and sign-out | 403 | `urn:talaan:problem:password-change-required` | go to Change password (no error page) |
| Wrong current password (counts toward lockout) | 403 | `urn:talaan:problem:wrong-current-password` | error on the Current password field |
| New password fails the server's policy | 422 | `urn:talaan:problem:password-policy` | shows the server's `detail` on New password (the server's rule wins over the checklist) |
| Throttled **or locked**: core reports both as throttled on purpose, so the answer doesn't reveal lockout state (Carl) | 429 + `Retry-After` | `urn:talaan:problem:throttled` | banner with the wait, button disabled; "If it keeps happening, ask an admin." |

The live checklist in the form is a convenience only; the 0.6.0 password policy on the server is the check.

## Security requirements for 0.6.0 (Patrick's review, adopted by Kyle)

a. Every non-GET under `/ui/api`, **including `POST /ui/api/session`** (which can't carry a CSRF
   token yet), requires a same-origin `Origin` or `Sec-Fetch-Site: same-origin`; otherwise 403.
b. `PATCH /ui/api/entry` rejects `userPassword` and operational attributes **on the server**, with a
   test. The UI hiding them is a convenience, not the rule.
c. The SPA fallback never serves `index.html` for `/ui/api/*`: unknown API paths are 404
   problem+json. Assets are served by tower-http `ServeDir`, not hand-made path joins.
d. `/ui/api` responses carry `Cache-Control: no-store` and **never** CORS headers (`/me` returns the
   CSRF token in a GET). Test: `Access-Control-Allow-Origin` is absent.
e. `POST /ui/api/session` goes through the same throttle and lockout path as `/ui/login`.
f. Reset follows the access rules (`rights().reset_password`: admins, or anyone a rule lets write
   `userPassword` on that entry, e.g. a delegated helpdesk; agreed with Patrick in the #8 review).
   Unlock stays admin-only. Both are checked in core and audited.
g. The chart pins the initContainer image by digest (at least tag = appVersion).
h. The CSP nonce is 128-bit from a CSPRNG; `index.html` is `no-store`.

Note: session cookies are stateless HMAC, so `DELETE /ui/api/session` clears the browser's cookie
but does not revoke it server-side (0.5.1 adds an epoch that a password change bumps). The UI
must not tell users "logged out everywhere"; it clears its query cache on logout.

## Serving the static UI

- Config: `[web] ui = "classic" | "tailwind"`, `assets_dir = "/srv/talaan-ui"`.
- With `tailwind`: serve files from `assets_dir` under `/ui/`, `/ui/api/*` as above, and an SPA
  fallback (any other `GET /ui/*` with `Accept: text/html` → `index.html`).
- Cache: `/ui/assets/*` (hashed names) `public, max-age=31536000, immutable`; `index.html` `no-store`.
- Chart: `web.ui: tailwind` adds an initContainer from `ghcr.io/talaan-dev/talaan-web-tailwind`,
  pinned by digest, that copies the static files into an emptyDir. It runs as 65532 with a
  read-only root FS and no capabilities, and needs no command: the image's entrypoint is
  `cp -RL /ui/. /assets/`, so mount the emptyDir at `/assets` in the initContainer and at
  `assets_dir` in Talaan's container. Tags: git `vX.Y.Z` → image `X.Y.Z`; the release job prints
  the digest and pushes a provenance attestation and an SBOM.

## Headers for /ui (exact)

```
Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self' 'nonce-{N}'; img-src 'self'; font-src 'self'; connect-src 'self'; manifest-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'
X-Content-Type-Options: nosniff
Referrer-Policy: same-origin
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Resource-Policy: same-origin
Permissions-Policy: camera=(), microphone=(), geolocation=()
```

**Style nonce: decided A (Kyle). B is kept for reference.** Both were measured in this repo's e2e tests.
Radix's Dialog/Sheet scroll lock (react-remove-scroll → react-style-singleton) injects a `<style>`
element at runtime. A hash can't allow it: its content changes with the scrollbar width.

- **A. Per-response nonce.** Talaan reads `index.html` once, replaces `__CSP_NONCE__` in
  `<meta name="csp-nonce" content="__CSP_NONCE__">` with a fresh 128-bit CSPRNG nonce per
  response, and sends the same value in `style-src 'self' 'nonce-{N}'`. The app calls `get-nonce`'s
  `setNonce` at startup. Scripts stay `'self'` only, and no inline style is ever built from data.
  Result: zero CSP violations on every screen (`npm run e2e`).
- **B. No nonce, our own CSS lock.** `style-src 'self'` only. Our stylesheet has
  `body[data-scroll-locked] { overflow: hidden }`, the attribute Radix sets, so the lock still works
  (asserted in e2e). The cost is one CSP violation logged each time a sheet or the palette opens
  (`NONCE=off npm run e2e` shows it), which is noise in any CSP reporting, plus a skipped
  scrollbar-gap padding, which doesn't matter here because the page body never scrolls.

The app supports both: with no nonce in the meta tag it simply doesn't set one.

Motion animates through `element.style` (CSSOM), which CSP allows, so no `unsafe-inline` is needed.
