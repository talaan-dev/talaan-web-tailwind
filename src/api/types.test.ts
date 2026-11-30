import { describe, expect, it } from 'vitest'
import { passwordSchema } from './types'

const policy = { min_length: 12, require_classes: 3, forbid_uid: true }
const check = (next: string, current = 'Old-password-1', confirm = next) =>
  passwordSchema(policy, 'carla').safeParse({ current, next, confirm })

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
