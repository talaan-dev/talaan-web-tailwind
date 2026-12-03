import { describe, expect, it } from 'vitest'
import { charCount, forbiddenValues, passwordSchema, policyRules } from './types'

const policy = { min_length: 12, max_length: 1024, require_classes: 3, forbid_uid: true }
const carla = forbiddenValues({ uid: ['carla'], cn: ['Carla Ramos'], mail: ['c.ramos@example.org'] })
const check = (next: string, current = 'Old-password-1', confirm = next) =>
  passwordSchema(policy, carla).safeParse({ current, next, confirm })

describe('password schema', () => {
  it('accepts a password that meets the policy', () => expect(check('Bright-river-42').success).toBe(true))
  it('rejects short, weak, uid-containing, reused or mismatched passwords', () => {
    expect(check('Short-1').success).toBe(false)
    expect(check('alllowercaseletters').success).toBe(false)
    expect(check('Carla-is-great-1').success).toBe(false)
    expect(check('Old-password-1').success).toBe(false)
    expect(check('Bright-river-42', 'Old-password-1', 'Bright-river-43').success).toBe(false)
    expect(check('Bright-river-42', '').success).toBe(false)
  })
})

import { canWrite } from './types'
describe('canWrite', () => {
  it('follows Writable case-insensitively and never allows userPassword', () => {
    expect(canWrite({ only: ['mail'] }, 'Mail')).toBe(true)
    expect(canWrite({ only: ['mail'] }, 'title')).toBe(false)
    expect(canWrite({ all_except: ['entryuuid'] }, 'title')).toBe(true)
    expect(canWrite({ all_except: ['entryuuid'] }, 'entryUUID')).toBe(false)
    expect(canWrite({ all_except: [] }, 'userPassword')).toBe(false)
    expect(canWrite('nothing', 'mail')).toBe(false)
    expect(canWrite({ only: ['Mail'] }, 'mail')).toBe(true) // server-side case doesn't matter either
    expect(canWrite({ all_except: ['entryUUID'] }, 'entryuuid')).toBe(false)
  })
})

describe('password policy, rule for rule with the server (Franco)', () => {
  const ok = (pw: string, p = policy, f = carla) => policyRules(p, f).every((r) => r.ok(pw))
  it('forbids each whole uid / cn / mail local part, any case, 3+ characters only', () => {
    expect(carla).toEqual(['carla', 'carla ramos', 'c.ramos'])
    expect(ok('Xx-CARLA RAMOS-9')).toBe(false) // whole cn, any case
    expect(ok('Ramos-Rules-99a')).toBe(true) // a word of the cn alone is fine: whole values only
    expect(ok('Ramos-and-Carla-9')).toBe(false) // but here the uid 'carla' is inside
    expect(ok('My-c.ramos-key-7')).toBe(false) // mail local part
    expect(forbiddenValues({ uid: ['al'], cn: ['Al'], mail: ['al@x.org'] })).toEqual([]) // < 3 chars: ignored
  })
  it('counts characters as the server does (Unicode scalar values), and checks max_length', () => {
    expect(charCount('🔒🔒')).toBe(2) // not 4 UTF-16 units
    const short = { ...policy, min_length: 4, max_length: 6, require_classes: 0, forbid_uid: false }
    expect(passwordSchema(short, []).safeParse({ current: 'x', next: '🔒🔒🔒🔒', confirm: '🔒🔒🔒🔒' }).success).toBe(true)
    const tooLong = passwordSchema(short, []).safeParse({ current: 'x', next: 'abcdefg', confirm: 'abcdefg' })
    expect(tooLong.error?.issues[0]?.message).toBe('New password: no more than 6 characters.')
  })
  it('ASCII classes: é counts as other; the classes rule is hidden when the policy requires 0', () => {
    expect(ok('éééééééééé1A', { ...policy, require_classes: 3 }, [])).toBe(true) // other + digit + upper
    expect(policyRules({ ...policy, require_classes: 0 }, []).map((r) => r.id)).toEqual(['length'])
  })
})
