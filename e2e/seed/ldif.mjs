#!/usr/bin/env node
// Writes the demo directory (src/api/demo-data.json) as LDIF, in history order, so Talaan records
// a real change log to time-travel over: adds, then manager and title changes, then leavers, then
// groups in all three kinds. Test data only (every demo user has the same known password).
//
//   node e2e/seed/ldif.mjs > seed.ldif
//   ldapmodify -x -H ldap://127.0.0.1:3389 -D cn=admin,dc=example,dc=org -y admin-pw -f seed.ldif
//
// Reusable by any Talaan e2e (it only needs the LDAP port and the root admin).
import { readFileSync } from 'node:fs'

const data = JSON.parse(readFileSync(new URL('../../src/api/demo-data.json', import.meta.url), 'utf8'))
const S = data.suffix
const person = (uid) => `uid=${uid},ou=people,${S}`
const group = (cn) => `cn=${cn},ou=groups,${S}`
const out = []
const block = (lines) => out.push(lines.filter(Boolean).join('\n'))

const members = new Map() // group cn -> uids, kept current through the history
const alive = new Set()
for (const [, op, uid, p = {}] of data.steps) {
  if (op === 'add') {
    alive.add(uid)
    for (const g of p.groups ?? []) members.set(g, [...(members.get(g) ?? []), uid])
    block([
      `dn: ${person(uid)}`,
      'changetype: add',
      'objectClass: top',
      'objectClass: person',
      'objectClass: organizationalPerson',
      'objectClass: inetOrgPerson',
      `uid: ${uid}`,
      `cn: ${p.cn}`,
      `sn: ${p.cn.split(' ').slice(1).join(' ') || p.cn}`,
      `title: ${p.title}`,
      `mail: ${uid}@example.org`,
      `departmentNumber: ${p.dept}`,
      p.manager && `manager: ${p.managerDn ?? person(p.manager)}`,
      `userPassword: ${data.demoPassword}`,
    ])
  } else if (op === 'mod') {
    const changes = []
    if (p.manager) changes.push(['replace: manager', `manager: ${person(p.manager)}`])
    if (p.title) changes.push(['replace: title', `title: ${p.title}`])
    block([`dn: ${person(uid)}`, 'changetype: modify', changes.map((c) => c.join('\n')).join('\n-\n'), '-'])
  } else {
    alive.delete(uid)
    block([`dn: ${person(uid)}`, 'changetype: delete'])
  }
}

let gid = 5000
for (const [cn, description] of Object.entries(data.groups)) {
  const uids = (members.get(cn) ?? []).filter((u) => alive.has(u))
  if (data.posixGroups.includes(cn))
    // memberUid as an admin might type it (capitalised), like the mock: uids compare case-insensitively.
    block([
      `dn: ${group(cn)}`, 'changetype: add', 'objectClass: top', 'objectClass: posixGroup', `cn: ${cn}`,
      `gidNumber: ${gid++}`, `description: ${description}`,
      ...uids.map((u) => `memberUid: ${u[0].toUpperCase()}${u.slice(1)}`),
    ])
  else
    block([
      `dn: ${group(cn)}`, 'changetype: add', 'objectClass: top', 'objectClass: groupOfNames', `cn: ${cn}`,
      `description: ${description}`, ...uids.map((u) => `member: ${person(u)}`),
    ])
}

process.stdout.write(out.join('\n\n') + '\n')
