import { policyRules, type PasswordPolicy } from '@/api'

// No look-alikes (Il1O0), so a password read out or typed from a screen survives.
const SETS = ['abcdefghijkmnopqrstuvwxyz', 'ABCDEFGHJKLMNPQRSTUVWXYZ', '23456789', '-_.!@#%+=?']

/** Uniform in [0, n) from the CSPRNG, without modulo bias (rejection sampling). */
function pick(n: number): number {
  const limit = Math.floor(0x1_0000_0000 / n) * n
  const buf = new Uint32Array(1)
  for (;;) {
    crypto.getRandomValues(buf)
    if (buf[0]! < limit) return buf[0]! % n
  }
}

/** A temporary password that passes the live policy for this person (resets obey it too): one of each class, then shuffled. */
export function generatePassword(policy: PasswordPolicy, forbidden: string[]): string {
  const length = Math.min(policy.max_length, Math.max(16, policy.min_length))
  const all = SETS.join('')
  const rules = policyRules(policy, forbidden)
  for (;;) {
    const chars = SETS.map((s) => s[pick(s.length)]!)
    while (chars.length < length) chars.push(all[pick(all.length)]!)
    for (let i = chars.length - 1; i > 0; i--) {
      const j = pick(i + 1)
      ;[chars[i], chars[j]] = [chars[j]!, chars[i]!]
    }
    const p = chars.join('')
    if (rules.every((r) => r.ok(p))) return p
  }
}
