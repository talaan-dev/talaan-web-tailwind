import demo from './demo-data.json'
import type { Api } from './http'
import { ApiError, PROBLEM, type Attrs, type ClusterStatus, type DirEvent, type Entry, type Me, type PasswordPolicy, type Rights, type Timeline } from './types'

// A small company whose history exercises the scrubber: joins, a manager move, title changes, leavers.
const SUFFIX = 'ou=people,dc=example,dc=org'
export const dnOf = (uid: string) => `uid=${uid},${SUFFIX}`
const ADMIN = dnOf('maria') // a directory manager (the admins group may read and write everything)
const ROOT = 'cn=admin,dc=example,dc=org' // the configured admin: also Cluster, unlock, backup, config

type P = { cn: string; title: string; manager?: string; managerDn?: string; dept: string; groups?: string[] }
const person = (uid: string, p: P): Attrs => ({
  objectClass: ['inetOrgPerson'],
  uid: [uid],
  cn: [p.cn],
  title: [p.title],
  mail: [`${uid}@example.org`],
  departmentNumber: [p.dept],
  memberOf: (p.groups ?? []).map((g) => `cn=${g},ou=groups,dc=example,dc=org`),
  // managerDn, when set, is the value as an admin typed it (kai's: mixed case, spaces after commas).
  ...(p.manager ? { manager: [p.managerDn ?? dnOf(p.manager)] } : {}),
})

type Step = [string, 'add', string, P] | [string, 'mod', string, Partial<P>] | [string, 'del', string]
// The same history the real-server e2e seeds into Talaan (e2e/seed/ldif.mjs), so both suites agree.
const script = demo.steps as Step[]

function buildLog(): DirEvent[] {
  const state = new Map<string, Attrs>()
  return script.map((s, i) => {
    const [time, op, uid] = s
    const dn = dnOf(uid)
    let entry: Entry | null = null
    if (s[1] === 'add') state.set(dn, person(uid, s[3]))
    else if (s[1] === 'mod') {
      const a = { ...state.get(dn)! }
      if (s[3].title) a.title = [s[3].title]
      if (s[3].manager) a.manager = [dnOf(s[3].manager)]
      state.set(dn, a)
    } else state.delete(dn)
    if (state.has(dn)) entry = { dn, attributes: state.get(dn)! }
    const kind = op === 'add' ? 'added' : op === 'mod' ? 'modified' : 'deleted'
    return { seq: i + 1, at_ms: Date.parse(time + ':00Z'), actor: ADMIN, dn, kind, entry }
  })
}

export const LOG = buildLog()

/** The directory as it was right after `seq`: what Talaan's asOf search returns. */
export function stateAt(seq: number): Entry[] {
  const m = new Map<string, Entry>()
  for (const e of LOG) {
    if (e.seq > seq) break
    if (e.entry) m.set(e.dn, e.entry)
    else m.delete(e.dn)
  }
  return [...m.values()]
}

const GROUP_INFO: Record<string, string> = demo.groups

/** Groups as Talaan stores them, derived here from people's memberOf. on-call is a posixGroup
 *  (memberUid holds uids, not DNs) so the UI exercises all three group kinds core knows. */
export function groupsAt(seq: number): Entry[] {
  const members = new Map<string, string[]>()
  for (const p of stateAt(seq))
    for (const g of p.attributes.memberOf ?? []) members.set(g, [...(members.get(g) ?? []), p.dn])
  return [...members].map(([dn, member]) => {
    const cn = dn.split(',')[0].split('=')[1]
    const info = { cn: [cn], description: [GROUP_INFO[cn] ?? ''] }
    return cn === 'on-call'
      ? { dn, attributes: { objectClass: ['posixGroup'], ...info, memberUid: member.map((d) => { const u = d.split(',')[0].split('=')[1]; return u[0].toUpperCase() + u.slice(1) }) } }
      : { dn, attributes: { objectClass: ['groupOfNames'], ...info, member } }
  })
}

const CLUSTER: ClusterStatus = {
  id: 1, state: 'Leader', leader: 1, term: 7, last_applied: 0, voters: [1, 2, 3],
  members: Object.fromEntries([1, 2, 3, 4].map((i) => [String(i), {
    raft_url: `https://talaan-${i - 1}.talaan:8443`, ldap_url: `ldaps://talaan-${i - 1}.talaan:636`, api_url: `https://talaan-${i - 1}.talaan:8443`,
  }])),
}

const POLICY: PasswordPolicy = { min_length: 12, max_length: 1024, require_classes: 3, forbid_uid: true }
const MOCK_CURRENT = 'Old-password-1'

// Server-side counters the mock keeps, like Talaan's throttle and lockout.
let csrfIssued = false
// ?pending previews a user an admin reset with "must change": like core#27, only Me and Change
// password work (other reads answer 403 password-change-required) until the password is changed.
let pending = typeof location !== 'undefined' && new URLSearchParams(location.search).has('pending')
const held = () => {
  if (pending) throw new ApiError(403, PROBLEM.passwordChangeRequired, 'Change your password first.')
}
let wrong = 0
let throttledUntil = 0
let lockedUntil = 0

export function resetMock() {
  wrong = throttledUntil = lockedUntil = 0
}

// Signals are accepted for interface parity with the HTTP client; the mock answers too fast to need them.
// ?fail=<method> makes that mock call fail, to preview and test error states.
const failing = (name: string) => new URLSearchParams(location.search).get('fail') === name
const boom = (name: string) => {
  if (failing(name)) throw new ApiError(500, 'about:blank', 'The directory did not answer in time.')
}
const wait = <T>(v: T) => new Promise<T>((r) => setTimeout(() => r(v), 120))

const OPERATIONAL = ['entryuuid', 'createtimestamp', 'modifytimestamp', 'creatorsname', 'modifiersname', 'memberof']
const helpdesk = () => new URLSearchParams(location.search).has('helpdesk')

function whoami(): string {
  // ?as=self previews the self-service experience as Carla; ?as=root the configured admin.
  const as = new URLSearchParams(location.search).get('as')
  return as === 'self' ? dnOf('carla') : as === 'root' ? ROOT : ADMIN
}
const isManager = (dn: string) => dn === ADMIN || dn === ROOT

export const mockApi = {
  async login(body: { username: string; password: string }): Promise<{ mustChange: boolean }> {
    await wait(null)
    if (!['maria', 'carla'].includes(body.username) || body.password !== MOCK_CURRENT)
      throw new ApiError(401, PROBLEM.invalidCredentials, 'That username and password don\'t match.')
    return { mustChange: pending }
  },
  async logout(): Promise<void> {
    csrfIssued = false
    await wait(null)
  },
  async me(): Promise<Me> {
    csrfIssued = true
    const dn = whoami()
    const admin = isManager(dn)
    // The configured admin is not an entry in the directory, so it has no profile.
    const all = stateAt(LOG.length).find((x) => x.dn === dn)?.attributes ?? { cn: ['Directory administrator'] }
    // While a change is pending, only uid / cn / mail (asked of Carl: the checklist needs them).
    const attributes = pending ? { uid: all.uid ?? [], cn: all.cn ?? [], mail: all.mail ?? [] } : all
    if (pending)
      return wait({ dn, attributes, csrf: 'mock-csrf', must_change_password: true, can: { admin: false, configured_admin: false, sections: ['me'], write: 'nothing' } })
    return wait({
      dn,
      attributes,
      csrf: 'mock-csrf',
      // ?mustchange previews a server that supports "choose a new password at the next sign-in".
      ...(new URLSearchParams(location.search).has('mustchange') ? { features: { must_change_at_next_login: true } } : {}),
      can: admin
        ? {
            admin,
            configured_admin: dn === ROOT,
            // Carl's /ui/api: managers get these; the configured admin also gets Cluster, before Me.
            sections: dn === ROOT ? ['people', 'groups', 'org', 'history', 'cluster', 'me'] : ['people', 'groups', 'org', 'history', 'me'],
            write: { all_except: OPERATIONAL },
          }
        : { admin, configured_admin: false, sections: ['me', 'org'], write: { only: ['mail', 'telephonenumber'] } },
    })
  },
  async search(o: { asOf?: number } = {}): Promise<Entry[]> {
    held()
    boom('search')
    return wait(stateAt(o.asOf ?? LOG.length))
  },
  async groups(o: { asOf?: number } = {}): Promise<Entry[]> {
    held()
    return wait(groupsAt(o.asOf ?? LOG.length))
  },
  async rights(dn: string): Promise<Rights> {
    held()
    const admin = isManager(whoami())
    const self = dn === whoami()
    return wait({
      read: 'all',
      write: admin ? { all_except: OPERATIONAL } : self ? { only: ['mail', 'telephonenumber'] } : 'nothing',
      change_own_password: self,
      add: admin,
      delete: admin,
      reset_password: (admin || helpdesk()) && !self, // ?helpdesk=1 previews a delegated helpdesk (self-service + reset)
    } satisfies Rights)
  },
  async reset(body: { dn: string; new: string; must_change?: boolean }): Promise<void> {
    held()
    await wait(null)
    if (!csrfIssued) throw new ApiError(403, PROBLEM.csrf, 'Your session token is missing. Reload the page and try again.')
    if (!isManager(whoami()) && !helpdesk()) throw new ApiError(403, PROBLEM.forbidden, "You don't have permission to reset this password.")
    if (body.new.length < POLICY.min_length) throw new ApiError(422, PROBLEM.policy, `Use at least ${POLICY.min_length} characters.`)
  },
  async cluster(): Promise<ClusterStatus> {
    held()
    boom('cluster')
    if (whoami() !== ROOT) throw new ApiError(403, PROBLEM.forbidden, 'Only the configured administrator can see the cluster.')
    // ?cluster=none previews a single server.
    if (new URLSearchParams(location.search).get('cluster') === 'none')
      throw new ApiError(404, PROBLEM.notClustered, 'This server is not part of a cluster.')
    // ?cluster=leaderless previews an election in progress.
    const leaderless = new URLSearchParams(location.search).get('cluster') === 'leaderless'
    return wait({ ...CLUSTER, last_applied: LOG.length, ...(leaderless ? { leader: null } : {}) })
  },
  async history(dn: string): Promise<DirEvent[]> {
    held()
    return wait(LOG.filter((e) => e.dn === dn))
  },
  async events(): Promise<DirEvent[]> {
    held()
    boom('events')
    // Like the server: the change feed is for directory managers and the configured admin.
    if (!isManager(whoami())) throw new ApiError(403, PROBLEM.forbidden, 'Only directory managers can read the change feed.')
    return wait([...LOG].reverse())
  },
  async timeline(): Promise<Timeline> {
    held()
    const f = LOG[0], h = LOG[LOG.length - 1]
    return wait({ first: { seq: f.seq, at_ms: f.at_ms }, head: { seq: h.seq, at_ms: h.at_ms } })
  },
  async passwordPolicy(): Promise<PasswordPolicy> {
    return wait(POLICY)
  },
  async changePassword(body: { current: string; new: string }): Promise<void> {
    await wait(null)
    if (!csrfIssued) throw new ApiError(403, PROBLEM.csrf, 'Your session token is missing. Reload the page and try again.')
    const now = Date.now()
    // Lockout looks exactly like throttling from outside, as in core.
    if (lockedUntil > now) throw new ApiError(429, PROBLEM.throttled, 'Too many attempts.', Math.ceil((lockedUntil - now) / 1000))
    if (throttledUntil > now) throw new ApiError(429, PROBLEM.throttled, 'Too many attempts.', Math.ceil((throttledUntil - now) / 1000))
    if (body.current !== MOCK_CURRENT) {
      wrong++
      if (wrong >= 5) lockedUntil = now + 15 * 60_000
      else if (wrong >= 3) throttledUntil = now + 2 * 60_000
      throw new ApiError(403, PROBLEM.wrongCurrent, "That's not your current password.")
    }
    wrong = 0
    pending = false
  },
} satisfies Api
