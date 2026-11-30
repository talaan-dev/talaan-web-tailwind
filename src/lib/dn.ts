import { first, type Entry } from '@/api'

/** DNs compare case-insensitively and ignore spaces around "," and "=" (RFC 4514); attribute
 *  values such as manager or member keep whatever case they were written in.
 *  shortcut: an escaped "\," inside a value is split and rejoined, which only affects comparison
 *  (both sides change the same way), never display. Upgrade to a real RFC 4514 parser if that ever matters. */
export const normDn = (dn: string) =>
  dn
    .split(',')
    .map((rdn) => rdn.split('=').map((s) => s.trim()).join('='))
    .join(',')
    .toLowerCase()

export const sameDn = (a: string | undefined, b: string | undefined) => !!a && !!b && normDn(a) === normDn(b)

/** Member DNs (normalised) of any group kind: groupOfNames (member), groupOfUniqueNames
 *  (uniqueMember, with its optional #'bits'B suffix) and posixGroup (memberUid, matched by uid). */
export function memberDns(g: Entry, people: Entry[]): string[] {
  const a = g.attributes
  const byUid = new Map(people.map((p) => [first(p, 'uid').toLowerCase(), normDn(p.dn)]))
  return [
    ...new Set([
      ...(a.member ?? []).map(normDn),
      ...(a.uniqueMember ?? []).map((d) => normDn(d.replace(/#'[01]*'B$/, ''))),
      ...(a.memberUid ?? []).map((u) => byUid.get(u.trim().toLowerCase()) ?? normDn(`uid=${u}`)),
    ]),
  ]
}
