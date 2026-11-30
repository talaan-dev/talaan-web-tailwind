# Demo seed for Talaan e2e

The demo directory behind this repo's mock (`src/api/demo-data.json`), written into a real Talaan.

- `ldif.mjs`: prints the seed as LDIF in history order: 16 people added, manager and title
  changes, 2 leavers, then 4 groups (3 `groupOfNames`, 1 `posixGroup`). Talaan records each as
  a change, so there is history to time-travel over. Some values are written the way people
  type them (Kai's `manager` in mixed case, `memberUid` capitalised) to test that DNs and uids
  compare case-insensitively.
- `talaan.toml`: a test config: suffix `dc=example,dc=org`, LDAP on 3389, HTTP on 8080, the web
  module on, and the seeded `admins` group allowed to manage the directory.

```sh
node e2e/seed/ldif.mjs > seed.ldif
ldapmodify -x -H ldap://127.0.0.1:3389 -D cn=admin,dc=example,dc=org -y admin-pw -f seed.ldif
```

Every demo user (`maria`, a directory manager through the `admins` group; `carla`, `joy`, `dan`, …
ordinary users) has the password in `demoPassword` in `src/api/demo-data.json`. **Test data only: never seed this into a real directory.**

The configured admin (`cn=admin,dc=example,dc=org`) signs in with `TALAAN_ADMIN_PASSWORD` for the
Cluster page. The `real-server` CI job starts Talaan (`TALAAN_IMAGE`), seeds it, and runs
`npm run e2e:real` once Talaan answers `/ui/api/me` with the `no-session` problem. Until then it
skips with a notice.
