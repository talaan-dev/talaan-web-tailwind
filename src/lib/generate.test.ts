import { describe, expect, it } from 'vitest'
import { policyRules } from '@/api'
import { generatePassword } from './generate'

describe('generatePassword', () => {
  it('always passes the live policy, for any username, and never repeats', () => {
    const policy = { min_length: 20, require_classes: 4, forbid_uid: true }
    const seen = new Set<string>()
    for (const uid of ['carla', 'a', 'ab', 'xyz']) {
      for (let i = 0; i < 200; i++) {
        const p = generatePassword(policy, uid)
        expect(policyRules(policy, uid).every((r) => r.ok(p))).toBe(true)
        expect(p).toHaveLength(20)
        expect(p).not.toMatch(/[Il1O0]/)
        seen.add(p)
      }
    }
    expect(seen.size).toBe(800)
  })

  it('is at least 16 characters even when the policy asks for less', () =>
    expect(generatePassword({ min_length: 8, require_classes: 1, forbid_uid: false }, 'x')).toHaveLength(16))
})
