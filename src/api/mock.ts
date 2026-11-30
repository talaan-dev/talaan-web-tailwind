import type { Api } from './http'
import { ApiError, PROBLEM, type Attrs, type ClusterStatus, type DirEvent, type Entry, type Me, type PasswordPolicy, type Rights, type Timeline } from './types'

// A small company whose history exercises the scrubber: joins, a manager move, title changes, leavers.
const SUFFIX = 'ou=people,dc=example,dc=org'
export const dnOf = (uid: string) => `uid=${uid},${SUFFIX}`
const ADMIN = dnOf('maria')

type P = { cn: string; title: string; manager?: string; dept: string; groups?: string[] }
const person = (uid: string, p: P): Attrs => ({
  objectClass: ['inetOrgPerson'],
  uid: [uid],
  cn: [p.cn],
  title: [p.title],
  mail: [`${uid}@example.org`],
  departmentNumber: [p.dept],
  memberOf: (p.groups ?? []).map((g) => `cn=${g},ou=groups,dc=example,dc=org`),
  // kai's manager is written as an admin might type it: mixed case, spaces after commas.
  ...(p.manager ? { manager: [uid === 'kai' ? 'UID=Paolo, OU=People, DC=example, DC=org' : dnOf(p.manager)] } : {}),
})

type Step = [string, 'add', string, P] | [string, 'mod', string, Partial<P>] | [string, 'del', string]
const script: Step[] = [
  ['2025-01-06T09:00', 'add', 'maria', { cn: 'Maria Santos', title: 'Chief executive officer', dept: 'Office', groups: ['admins'] }],
  ['2025-01-06T09:05', 'add', 'jose', { cn: 'Jose Reyes', title: 'VP engineering', manager: 'maria', dept: 'Engineering', groups: ['engineering'] }],
  ['2025-01-06T09:06', 'add', 'ana', { cn: 'Ana Cruz', title: 'VP people', manager: 'maria', dept: 'People', groups: ['people-team'] }],
  ['2025-01-06T09:07', 'add', 'ramon', { cn: 'Ramon Dela Cruz', title: 'Finance lead', manager: 'maria', dept: 'Finance' }],
  ['2025-01-06T09:10', 'add', 'liza', { cn: 'Liza Bautista', title: 'Engineering manager, platform', manager: 'jose', dept: 'Engineering', groups: ['engineering'] }],
  ['2025-01-06T09:12', 'add', 'mark', { cn: 'Mark Villanueva', title: 'Site reliability engineer', manager: 'liza', dept: 'Engineering', groups: ['engineering', 'on-call'] }],
  ['2025-01-06T09:13', 'add', 'joy', { cn: 'Joy Mendoza', title: 'Backend engineer', manager: 'liza', dept: 'Engineering', groups: ['engineering'] }],
  ['2025-01-06T09:14', 'add', 'carla', { cn: 'Carla Ramos', title: 'Frontend engineer', manager: 'liza', dept: 'Engineering', groups: ['engineering'] }],
  ['2025-01-06T09:20', 'add', 'rose', { cn: 'Rose Navarro', title: 'Recruiter', manager: 'ana', dept: 'People', groups: ['people-team'] }],
  ['2025-01-06T09:21', 'add', 'ella', { cn: 'Ella Flores', title: 'Accountant', manager: 'ramon', dept: 'Finance' }],
  ['2025-03-03T10:00', 'add', 'paolo', { cn: 'Paolo Garcia', title: 'Engineering manager, apps', manager: 'jose', dept: 'Engineering', groups: ['engineering'] }],
  ['2025-03-10T08:30', 'mod', 'carla', { manager: 'paolo' }],
  ['2025-05-19T09:00', 'add', 'ben', { cn: 'Ben Torres', title: 'Backend engineer', manager: 'liza', dept: 'Engineering', groups: ['engineering'] }],
  ['2025-07-01T09:00', 'add', 'dan', { cn: 'Dan Aquino', title: 'Mobile engineer', manager: 'paolo', dept: 'Engineering', groups: ['engineering'] }],
  ['2025-08-15T14:00', 'mod', 'joy', { title: 'Senior backend engineer' }],
  ['2025-09-01T09:00', 'add', 'luis', { cn: 'Luis Castillo', title: 'People partner', manager: 'ana', dept: 'People', groups: ['people-team'] }],
  ['2025-11-20T17:00', 'del', 'rose'],
  ['2026-02-02T09:00', 'add', 'nina', { cn: 'Nina Ocampo', title: 'Recruiter', manager: 'ana', dept: 'People', groups: ['people-team'] }],
  ['2026-04-13T11:00', 'mod', 'mark', { manager: 'jose', title: 'Staff site reliability engineer' }],
  ['2026-06-01T09:00', 'mod', 'liza', { title: 'Director, platform' }],
  ['2026-09-07T09:00', 'add', 'kai', { cn: 'Kai Lim', title: 'Frontend engineer', manager: 'paolo', dept: 'Engineering', groups: ['engineering'] }],
  ['2026-10-26T17:00', 'del', 'ben'],
  ['2026-11-24T10:00', 'mod', 'ana', { title: 'Chief people officer' }],
]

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

const GROUP_INFO: Record<string, string> = {
  admins: 'Can change anything in the directory',
  engineering: 'Everyone who builds the product',
  'on-call': 'Paged when production breaks',
  'people-team': 'Hiring, onboarding and people care',
}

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

const POLICY: PasswordPolicy = { min_length: 12, require_classes: 3, forbid_uid: true }
const MOCK_CURRENT = 'Old-password-1'

// Server-side counters the mock keeps, like Talaan's throttle and lockout.
let csrfIssued = false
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
  // ?as=self previews the self-service experience as Carla.
  return new URLSearchParams(location.search).get('as') === 'self' ? dnOf('carla') : ADMIN
}

export const mockApi = {
  async login(body: { username: string; password: string }): Promise<void> {
    await wait(null)
    if (!['maria', 'carla'].includes(body.username) || body.password !== MOCK_CURRENT)
      throw new ApiError(401, PROBLEM.invalidCredentials, 'That username and password don\'t match.')
  },
  async logout(): Promise<void> {
    csrfIssued = false
    await wait(null)
  },
  async me(): Promise<Me> {
    csrfIssued = true
    const dn = whoami()
    const admin = dn === ADMIN
    const e = stateAt(LOG.length).find((x) => x.dn === dn)!
    return wait({
      dn,
      attributes: e.attributes,
      csrf: 'mock-csrf',
      // ?mustchange previews a server that supports "choose a new password at the next sign-in".
      ...(new URLSearchParams(location.search).has('mustchange') ? { features: { must_change_at_next_login: true } } : {}),
      can: admin
        ? { admin, sections: ['people', 'groups', 'org', 'history', 'cluster', 'me'], write: { all_except: OPERATIONAL } }
        : { admin, sections: ['me', 'org'], write: { only: ['mail', 'telephonenumber'] } },
    })
  },
  async search(o: { asOf?: number } = {}): Promise<Entry[]> {
    boom('search')
    return wait(stateAt(o.asOf ?? LOG.length))
  },
  async groups(o: { asOf?: number } = {}): Promise<Entry[]> {
    return wait(groupsAt(o.asOf ?? LOG.length))
  },
  async rights(dn: string): Promise<Rights> {
    const admin = whoami() === ADMIN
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
    await wait(null)
    if (!csrfIssued) throw new ApiError(403, PROBLEM.csrf, 'Your session token is missing. Reload the page and try again.')
    if (whoami() !== ADMIN && !helpdesk()) throw new ApiError(403, PROBLEM.forbidden, "You don't have permission to reset this password.")
    if (body.new.length < POLICY.min_length) throw new ApiError(422, PROBLEM.policy, `Use at least ${POLICY.min_length} characters.`)
  },
  async cluster(): Promise<ClusterStatus> {
    // ?cluster=none previews a single server.
    if (new URLSearchParams(location.search).get('cluster') === 'none')
      throw new ApiError(404, PROBLEM.notClustered, 'This server is not part of a cluster.')
    return wait({ ...CLUSTER, last_applied: LOG.length })
  },
  async history(dn: string): Promise<DirEvent[]> {
    return wait(LOG.filter((e) => e.dn === dn))
  },
  async events(): Promise<DirEvent[]> {
    boom('events')
    return wait([...LOG].reverse())
  },
  async timeline(): Promise<Timeline> {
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
  },
} satisfies Api
