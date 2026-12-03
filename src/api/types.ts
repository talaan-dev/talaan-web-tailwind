// zod/mini: the same schemas with a tree-shakable API (classic zod was ~16% of the bundle).
import { z } from 'zod/mini'

// Shapes follow talaan-api's JSON (entry_json, DirectoryEvent) and docs/API-NEEDS.md.
export type Attrs = Record<string, string[]>
export type Entry = { dn: string; attributes: Attrs }
export type EventKind = 'added' | 'modified' | 'deleted' | 'renamed'
export type DirEvent = {
  seq: number
  at_ms: number
  actor: string
  dn: string
  kind: EventKind
  entry: Entry | null
}
export type Point = { seq: number; at_ms: number }
export type Timeline = { first: Point; head: Point }
export type Section = 'people' | 'groups' | 'org' | 'history' | 'cluster' | 'me'
/** core's Visible (what you may read): attribute names come lowercased; compare case-insensitively. */
export type Grant = 'all' | 'nothing' | { only: string[] }
/** core's Writable: never claims more than modify() accepts. Server-kept attributes are already left out. */
export type Writable = 'nothing' | { only: string[] } | { all_except: string[] }
/** core's Directory::rights(who, dn), as GET /ui/api/rights?dn= returns it for the signed-in user. */
export type Rights = {
  read: Grant
  write: Writable
  add: boolean
  delete: boolean
  change_own_password: boolean // your own entry; the UI still asks for the current password
  reset_password: boolean // someone else's, by the access rules (admins or a delegated helpdesk)
}

/** May this attribute be edited? Case-insensitive; userPassword never, it has its own endpoints. */
export function canWrite(w: Writable, attr: string): boolean {
  const a = attr.toLowerCase()
  if (a === 'userpassword' || w === 'nothing') return false
  // Lowercase both sides: correct even if a server ever sends mixed-case names.
  const has = (names: string[]) => names.some((n) => n.toLowerCase() === a)
  return 'only' in w ? has(w.only) : !has(w.all_except)
}
export type Me = {
  dn: string
  attributes: Attrs
  csrf: string
  /** admin: a directory manager (admin views). configured_admin: the configured admin only
   *  (Cluster, unlock, disable, backup, config): gate those on it, never on admin. */
  can: { admin: boolean; configured_admin: boolean; sections: Section[]; write: Writable }
  /** True after an admin reset with must_change: only Me and Change password work until it's done. */
  must_change_password?: boolean
  /** Server features the UI may offer; absent means no. */
  features?: { must_change_at_next_login?: boolean }
}
/** talaan-raft's Status, as GET /ui/api/cluster returns it for admins. */
export type ClusterMember = { raft_url: string; ldap_url: string; api_url: string }
export type ClusterStatus = {
  id: number // the member that answered
  state: 'Leader' | 'Follower' | 'Candidate' | 'Learner'
  leader: number | null
  term: number
  last_applied: number | null
  voters: number[]
  members: Record<string, ClusterMember>
}
/** core's password_policy() (Franco): lengths in characters (Unicode scalar values), ASCII classes. */
export type PasswordPolicy = {
  min_length: number
  max_length: number
  require_classes: number // how many of: lower [a-z], upper [A-Z], digit [0-9], other (0-4)
  forbid_uid: boolean // no uid, cn or mail local part (whole value, 3+ chars, any case) inside it
}

/** Problem `type`s /ui/api uses (docs/API-NEEDS.md). The UI matches on these, never on status alone. */
export const PROBLEM = {
  noSession: 'urn:talaan:problem:no-session', // 401: sign in again
  invalidCredentials: 'urn:talaan:problem:invalid-credentials', // 401 from POST /session only
  csrf: 'urn:talaan:problem:csrf', // 403: missing or wrong X-CSRF-Token, or a cross-site request
  wrongCurrent: 'urn:talaan:problem:wrong-current-password', // 403
  forbidden: 'urn:talaan:problem:forbidden',
  passwordChangeRequired: 'urn:talaan:problem:password-change-required', // 403 while 'must change' is pending // 403: the access rules don't allow it (e.g. a reset by a non-admin)
  policy: 'urn:talaan:problem:password-policy', // 422, detail says which rule
  // 429 + Retry-After, for throttling AND lockout: core deliberately doesn't reveal which (Carl).
  throttled: 'urn:talaan:problem:throttled',
  notClustered: 'urn:talaan:problem:not-clustered', // 404 on /cluster: a single server
} as const

/** RFC 9457 problem+json, as /ui/api answers errors. */
export class ApiError extends Error {
  status: number
  type: string
  detail: string
  retryAfter?: number
  constructor(status: number, type: string, detail: string, retryAfter?: number) {
    super(detail)
    this.status = status
    this.type = type
    this.detail = detail
    this.retryAfter = retryAfter
  }
}

export const first = (e: Entry | undefined, attr: string) => e?.attributes[attr]?.[0] ?? ''

export function classesOf(s: string) {
  return [/[a-z]/, /[A-Z]/, /[0-9]/, /[^a-zA-Z0-9]/].filter((r) => r.test(s)).length
}

/** Characters as the server counts them (Unicode scalar values, not UTF-16 units). */
export const charCount = (s: string) => [...s].length

/** What forbid_uid forbids for one entry: every uid, every cn (whole value), every mail's local
 *  part; only values of 3+ characters count, compared case-insensitively. */
export function forbiddenValues(attrs: Attrs): string[] {
  const values = [...(attrs.uid ?? []), ...(attrs.cn ?? []), ...(attrs.mail ?? []).map((m) => m.split('@')[0] ?? '')]
  return [...new Set(values.map((v) => v.toLowerCase()).filter((v) => charCount(v) >= 3))]
}

/** The live checklist and the zod schema share these rules, so what you see is what's enforced
 *  (the server still checks). max_length isn't listed: it only shows up as an error when broken. */
export function policyRules(p: PasswordPolicy, forbidden: string[]) {
  return [
    { id: 'length', label: `At least ${p.min_length} characters`, ok: (s: string) => charCount(s) >= p.min_length },
    ...(p.require_classes > 0
      ? [{ id: 'classes', label: `${p.require_classes} of: lowercase, uppercase, number, symbol`, ok: (s: string) => classesOf(s) >= p.require_classes }]
      : []),
    ...(p.forbid_uid && forbidden.length
      ? [{ id: 'uid', label: 'Does not contain your username or name', ok: (s: string) => !forbidden.some((f) => s.toLowerCase().includes(f)) }]
      : []),
  ]
}

export function passwordSchema(p: PasswordPolicy, forbidden: string[]) {
  const rules = policyRules(p, forbidden)
  return z
    .object({
      current: z.string().check(z.minLength(1, 'Enter your current password.')),
      next: z.string(),
      confirm: z.string(),
    })
    .check(
      z.superRefine((v, ctx) => {
      const failed = rules.find((r) => !r.ok(v.next))
      if (charCount(v.next) > p.max_length)
        ctx.addIssue({ code: 'custom', path: ['next'], message: `New password: no more than ${p.max_length} characters.` })
      else if (failed) ctx.addIssue({ code: 'custom', path: ['next'], message: `New password: ${failed.label.toLowerCase()}.` })
      else if (v.next === v.current)
        ctx.addIssue({ code: 'custom', path: ['next'], message: 'Choose a password different from your current one.' })
      if (v.confirm !== v.next) ctx.addIssue({ code: 'custom', path: ['confirm'], message: "The two new passwords don't match." })
      }),
    )
}
