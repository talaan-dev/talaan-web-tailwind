import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createHttpApi, safeNext } from './http'
import { startStub } from './stub-server'
import { ApiError, PROBLEM } from './types'

let stub: Awaited<ReturnType<typeof startStub>>
let inits: RequestInit[]
let noSession: ReturnType<typeof vi.fn<(next: string, expired: boolean) => void>>
let changeRequired: ReturnType<typeof vi.fn<() => void>>
const client = () =>
  createHttpApi({
    base: stub.base,
    onNoSession: noSession,
    onChangeRequired: changeRequired,
    fetch: (input, init) => (inits.push(init!), fetch(input, init)),
  })
const rejects = async (p: Promise<unknown>) => {
  try {
    await p
  } catch (e) {
    return e as ApiError
  }
  throw new Error('expected a rejection')
}

beforeEach(async () => {
  stub = await startStub()
  inits = []
  noSession = vi.fn<(next: string, expired: boolean) => void>()
  changeRequired = vi.fn<() => void>()
})
afterEach(() => stub.close())

describe('http client against the stub', () => {
  it('no session: typed error and a login redirect with a safe return path', async () => {
    const err = await rejects(client().me())
    expect(err).toBeInstanceOf(ApiError)
    expect([err.status, err.type]).toEqual([401, PROBLEM.noSession])
    expect(noSession).toHaveBeenCalledWith('/ui/', false) // a first visit isn't 'expired'
  })

  it('a session that worked and then ended is reported as expired (S8)', async () => {
    const api = client()
    await api.login({ username: 'maria', password: 'Old-password-1' })
    await api.me()
    stub.expire()
    expect((await rejects(api.timeline())).type).toBe(PROBLEM.noSession)
    expect(noSession).toHaveBeenCalledWith('/ui/', true)
  })

  it('every 401 after a working session says expired, even when several land at once (S8)', async () => {
    const api = client()
    await api.login({ username: 'maria', password: 'Old-password-1' })
    await api.me()
    stub.expire()
    await Promise.all([rejects(api.timeline()), rejects(api.timeline())])
    expect(noSession.mock.calls).toEqual([['/ui/', true], ['/ui/', true]])
  })

  it('wrong sign-in is its own type and does not redirect', async () => {
    const err = await rejects(client().login({ username: 'maria', password: 'nope' }))
    expect(err.type).toBe(PROBLEM.invalidCredentials)
    expect(noSession).not.toHaveBeenCalled()
  })

  it('sends same-origin credentials, and the CSRF token from /me on every non-GET', async () => {
    const api = client()
    await api.login({ username: 'maria', password: 'Old-password-1' })
    const me = await api.me()
    await api.changePassword({ current: 'Old-password-1', new: 'Bright-river-42' })
    expect(inits.every((i) => i.credentials === 'same-origin')).toBe(true)
    const post = stub.seen.find((s) => s.path === '/ui/api/password')!
    expect(post.headers['x-csrf-token']).toBe(me.csrf)
    expect(stub.seen.filter((s) => s.method === 'GET').every((s) => !s.headers['x-csrf-token'])).toBe(true)
  })

  it('sign-in picks up the rotated token, so the first write works without reading /me first', async () => {
    const api = client()
    await api.login({ username: 'maria', password: 'Old-password-1' })
    await api.changePassword({ current: 'Old-password-1', new: 'Bright-river-42' })
  })

  it('a password change rotates the token, and the next write still works', async () => {
    const api = client()
    await api.login({ username: 'maria', password: 'Old-password-1' })
    await api.changePassword({ current: 'Old-password-1', new: 'Bright-river-42' })
    await api.changePassword({ current: 'Old-password-1', new: 'Calm-harbour-77' }) // the stub keeps the old password
    const posts = stub.seen.filter((s) => s.path === '/ui/api/password')
    expect(posts[0].headers['x-csrf-token']).not.toBe(posts[1].headers['x-csrf-token'])
  })

  it('a stale token: refresh /me once, retry once; a second refusal surfaces', async () => {
    const api = client()
    await api.login({ username: 'maria', password: 'Old-password-1' })
    stub.rotateCsrf()
    await api.changePassword({ current: 'Old-password-1', new: 'Bright-river-42' })
    const posts = stub.seen.filter((s) => s.path === '/ui/api/password')
    expect(posts).toHaveLength(2) // the refused one, then the retry
  })

  it('password errors map by type, with Retry-After', async () => {
    const api = client()
    await api.login({ username: 'maria', password: 'Old-password-1' })
    await api.me()
    for (let i = 0; i < 3; i++) expect((await rejects(api.changePassword({ current: 'bad', new: 'Bright-river-42' }))).type).toBe(PROBLEM.wrongCurrent)
    const t = await rejects(api.changePassword({ current: 'bad', new: 'Bright-river-42' }))
    expect([t.status, t.type, t.retryAfter]).toEqual([429, PROBLEM.throttled, 120])
  })

  it('the server policy wins: 422 detail comes through', async () => {
    const api = client()
    await api.login({ username: 'maria', password: 'Old-password-1' })
    await api.me()
    const e = await rejects(api.changePassword({ current: 'Old-password-1', new: 'short' }))
    expect([e.type, e.detail]).toEqual([PROBLEM.policy, 'Use at least 12 characters.'])
  })

  it('search sends the filter and asOf; groups ask for all three kinds', async () => {
    const api = client()
    await api.login({ username: 'maria', password: 'Old-password-1' })
    const past = await api.search({ asOf: 5 })
    expect(past).toHaveLength(5)
    await api.groups()
    const q = new URLSearchParams(stub.seen.at(-1)!.path.split('?')[1])
    expect(q.get('filter')).toBe('(|(objectClass=groupOfNames)(objectClass=groupOfUniqueNames)(objectClass=posixGroup))')
    expect(stub.seen.at(-2)!.path).toContain('asOf=5')
  })

  it('a non-JSON error becomes a generic typed error', async () => {
    const api = client()
    stub.failNextWith(502)
    const e = await rejects(api.timeline())
    expect([e.status, e.type]).toEqual([502, 'about:blank'])
  })

  it('sign out with a stale token refreshes it once and really ends the session', async () => {
    const api = client()
    await api.login({ username: 'maria', password: 'Old-password-1' })
    stub.rotateCsrf() // e.g. the password was changed in another tab
    await api.logout()
    expect(stub.seen.filter((s) => s.method === 'DELETE')).toHaveLength(2)
    expect((await rejects(api.me())).type).toBe(PROBLEM.noSession) // the server agrees: signed out
  })

  it('a failed sign out throws, so the UI does not pretend', async () => {
    const api = client()
    await api.login({ username: 'maria', password: 'Old-password-1' })
    stub.failNextWith(503)
    expect((await rejects(api.logout())).status).toBe(503)
    await api.me() // still signed in, and the client still works
  })

  it('never retries a failed POST', async () => {
    const api = client()
    await api.login({ username: 'maria', password: 'Old-password-1' })
    await api.me()
    stub.failNextWith(503)
    await rejects(api.changePassword({ current: 'Old-password-1', new: 'Bright-river-42' }))
    expect(stub.seen.filter((s) => s.path === '/ui/api/password')).toHaveLength(1)
  })

  it('aborts when the signal fires (route change)', async () => {
    const ac = new AbortController()
    ac.abort()
    const e = await rejects(client().timeline(ac.signal))
    expect((e as unknown as Error).name).toBe('AbortError')
  })

  it('admin reset sends dn + new with the CSRF token; the server policy wins', async () => {
    const api = client()
    await api.login({ username: 'maria', password: 'Old-password-1' })
    await api.reset({ dn: 'uid=carla,ou=people,dc=example,dc=org', new: 'Temp-password-2026' })
    const post = stub.seen.find((s) => s.path === '/ui/api/password/reset')!
    expect(post.headers['x-csrf-token']).toMatch(/^stub-csrf-/)
    expect(post.body).toEqual({ dn: 'uid=carla,ou=people,dc=example,dc=org', new: 'Temp-password-2026' })
    expect((await rejects(api.reset({ dn: 'uid=carla,ou=people,dc=example,dc=org', new: 'short' }))).type).toBe(PROBLEM.policy)
  })

  it('rights are asked per person', async () => {
    const api = client()
    await api.login({ username: 'maria', password: 'Old-password-1' })
    expect((await api.rights('uid=carla,ou=people,dc=example,dc=org')).reset_password).toBe(true)
    expect(stub.seen.at(-1)!.path).toBe('/ui/api/rights?dn=uid%3Dcarla%2Cou%3Dpeople%2Cdc%3Dexample%2Cdc%3Dorg')
  })

  it('must change at next login: sign-in says so, other calls send you to the form, the change lifts it', async () => {
    stub.setPending(true)
    const api = client()
    expect(await api.login({ username: 'maria', password: 'Old-password-1' })).toEqual({ mustChange: true })
    expect((await rejects(api.search())).type).toBe(PROBLEM.passwordChangeRequired)
    expect(changeRequired).toHaveBeenCalledTimes(1)
    expect(noSession).not.toHaveBeenCalled()
    await api.passwordPolicy() // allowed while pending
    await api.changePassword({ current: 'Old-password-1', new: 'Bright-river-42' })
    expect(await api.search()).toHaveLength(14)
  })

  it('not clustered is a typed 404', async () => {
    const api = client()
    await api.login({ username: 'maria', password: 'Old-password-1' })
    expect((await rejects(api.cluster())).type).toBe(PROBLEM.notClustered)
  })
})

describe('safeNext', () => {
  const o = 'https://dir.example.org'
  it.each([
    ['/ui/people?x=1', '/ui/people?x=1'],
    ['/ui/org?asOf=3', '/ui/org?asOf=3'],
    ['//evil.example', '/ui/'],
    ['/ui//evil.example/x', '/ui/'],
    ['https://evil.example/ui/org', '/ui/'],
    ['javascript:alert(1)', '/ui/'],
    ['/ui/\\evil.example', '/ui/'],
    ['/\\evil.example', '/ui/'],
    ['/ui/../etc/passwd', '/ui/'],
    ['/ui/api/me', '/ui/'],
    ['/ui/login?next=/ui/org', '/ui/'],
    ['', '/ui/'],
    [null, '/ui/'],
  ])('%s → %s', (raw, want) => expect(safeNext(raw, o)).toBe(want))
})
