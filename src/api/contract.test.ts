import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ENDPOINTS } from './http'
import { PROBLEM } from './types'

// The doc is the contract with Carl's server; this fails when the two drift apart.
const doc = readFileSync(new URL('../../docs/API-NEEDS.md', import.meta.url), 'utf8')

describe('contract: client ↔ docs/API-NEEDS.md', () => {
  it('every endpoint the client calls is documented', () => {
    const documented = new Set([...doc.matchAll(/`(GET|POST|PATCH|DELETE) (\/ui\/api\/[a-z/]+)/g)].map((m) => `${m[1]} ${m[2]}`))
    expect(ENDPOINTS.filter((e) => !documented.has(e))).toEqual([])
  })

  it('problem types match the error contract exactly', () => {
    const documented = new Set(doc.match(/urn:talaan:problem:[a-z-]+/g))
    expect([...documented].sort()).toEqual(Object.values(PROBLEM).sort())
  })
})
