import { describe, expect, it } from 'vitest'
import type { Entry } from '@/api'
import { memberDns, normDn, sameDn } from './dn'

const person = (uid: string): Entry => ({ dn: `uid=${uid},ou=people,dc=example,dc=org`, attributes: { uid: [uid] } })
const people = [person('carla'), person('mark')]

describe('DN comparison', () => {
  it('ignores case and spaces around separators', () => {
    expect(sameDn('UID=Carla, OU=People,dc=Example,  DC=org', 'uid=carla,ou=people,dc=example,dc=org')).toBe(true)
    expect(sameDn('uid=carla,ou=people', 'uid=carlo,ou=people')).toBe(false)
    expect(sameDn(undefined, 'uid=x')).toBe(false)
    expect(normDn('CN = Admins , OU=Groups')).toBe('cn=admins,ou=groups')
  })

  it('finds members of all three group kinds whatever their case', () => {
    const g = (attributes: Entry['attributes']): Entry => ({ dn: 'cn=g,ou=groups', attributes })
    const carla = normDn(people[0]!.dn)
    expect(memberDns(g({ member: ['UID=Carla, OU=People, DC=Example, DC=Org'] }), people)).toEqual([carla])
    expect(memberDns(g({ uniqueMember: ["uid=CARLA,ou=people,dc=example,dc=org#'0101'B"] }), people)).toEqual([carla])
    expect(memberDns(g({ memberUid: [' Carla '] }), people)).toEqual([carla])
    expect(memberDns(g({ member: [people[0]!.dn], memberUid: ['carla'] }), people)).toEqual([carla]) // no duplicates
  })
})
