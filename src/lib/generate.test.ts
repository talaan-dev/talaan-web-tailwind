import { describe, expect, it } from 'vitest'
import { policyRules } from '@/api'
import { generatePassword } from './generate'

describe('generatePassword', () => {
  it('always passes the live policy, for any username, and never repeats', () => {
    const policy = { min_length: 20, max_length: 1024, require_classes: 4, forbid_uid: true }
    const seen = new Set<string>()
    const people = [['carla', 'carla ramos', 'c.ramos'], ['abc'], ['xyz', 'kai'], []]
    for (const forbidden of people) {
      for (let i = 0; i < 200; i++) {
        const p = generatePassword(policy, forbidden)!
        expect(policyRules(policy, forbidden).every((r) => r.ok(p))).toBe(true)
        expect(p).toHaveLength(20)
        expect(p).not.toMatch(/[Il1O0]/)
        seen.add(p)
      }
    }
    expect(seen.size).toBe(800)
  })

  it('is at least 16 characters even when the policy asks for less', () =>
    expect(generatePassword({ min_length: 8, max_length: 1024, require_classes: 1, forbid_uid: false }, [])).toHaveLength(16))

  it('never longer than max_length', () =>
    expect(generatePassword({ min_length: 8, max_length: 12, require_classes: 4, forbid_uid: false }, [])).toHaveLength(12))
})

it('gives up (null) instead of hanging when the policy cannot be met', () => {
  // 4 classes need 4 characters, but max_length allows only 3.
  expect(generatePassword({ min_length: 1, max_length: 3, require_classes: 4, forbid_uid: false }, [])).toBeNull()
})
