// Test-only stand-in for Talaan's /ui/api, built from the client's ENDPOINTS and the
// contract in docs/API-NEEDS.md. It enforces what the real server must: a session,
// CSRF on every non-GET, problem+json errors with the agreed types, Retry-After.
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { ENDPOINTS } from './http'
import { groupsAt, LOG, stateAt } from './mock'
import { PROBLEM } from './types'

export type Seen = { method: string; path: string; headers: IncomingMessage['headers']; body: unknown }

export async function startStub() {
  const seen: Seen[] = []
  let session = false
  // Like talaan-web, the token follows the cookie: a new one after sign-in and after a password change.
  const token = () => 'stub-csrf-' + Math.random().toString(36).slice(2)
  let csrf = token()
  let wrong = 0
  let failNext: number | null = null // force one status, e.g. 503, for retry tests
  let pending = false // a reset with must_change (core#27)

  const json = (res: ServerResponse, status: number, body?: unknown) => {
    res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(body === undefined ? undefined : JSON.stringify(body))
  }
  const problem = (res: ServerResponse, status: number, type: string, detail: string, retryAfter?: number) => {
    res.writeHead(status, { 'content-type': 'application/problem+json', ...(retryAfter ? { 'retry-after': String(retryAfter) } : {}) })
    res.end(JSON.stringify({ type, title: 'error', status, detail }))
  }

  const server = createServer(async (req, res) => {
    const url = new URL(req.url!, 'http://stub')
    let raw = ''
    for await (const c of req) raw += c
    const body = raw ? JSON.parse(raw) : undefined
    const ep = `${req.method} ${url.pathname}`
    seen.push({ method: req.method!, path: url.pathname + url.search, headers: req.headers, body })
    if (failNext) {
      const s = failNext
      failNext = null
      return res.writeHead(s, { 'content-type': 'text/html' }).end('<h1>bad gateway</h1>')
    }
    if (!(ENDPOINTS as readonly string[]).includes(ep)) return problem(res, 404, 'about:blank', 'No such endpoint.')
    if (req.method !== 'GET' && ep !== 'POST /ui/api/session' && req.headers['x-csrf-token'] !== csrf)
      return problem(res, 403, PROBLEM.csrf, 'Reload the page and try again.')
    if (ep === 'POST /ui/api/session') {
      if (body?.username !== 'maria' || body?.password !== 'Old-password-1')
        return problem(res, 401, PROBLEM.invalidCredentials, "That username and password don't match.")
      session = true
      csrf = token()
      return pending ? json(res, 200, { csrf, must_change_password: true }) : json(res, 204)
    }
    if (!session) return problem(res, 401, PROBLEM.noSession, 'Sign in again.')
    const exempt = ['GET /ui/api/me', 'GET /ui/api/password/policy', 'POST /ui/api/password', 'DELETE /ui/api/session']
    if (pending && !exempt.includes(ep)) return problem(res, 403, PROBLEM.passwordChangeRequired, 'Change your password first.')
    const head = LOG.length
    const asOf = url.searchParams.has('asOf') ? Number(url.searchParams.get('asOf')) : head
    switch (ep) {
      case 'DELETE /ui/api/session': session = false; return json(res, 204)
      case 'GET /ui/api/me': {
        const dn = 'uid=maria,ou=people,dc=example,dc=org'
        return json(res, 200, { dn, attributes: stateAt(head).find((e) => e.dn === dn)!.attributes, csrf, can: { admin: true, configured_admin: false, sections: ['people'], write: { all_except: ['entryuuid'] } } })
      }
      case 'GET /ui/api/search':
        return json(res, 200, (url.searchParams.get('filter') ?? '').includes('groupOfNames') ? groupsAt(asOf) : stateAt(asOf))
      case 'GET /ui/api/history': return json(res, 200, LOG.filter((e) => e.dn === url.searchParams.get('dn')))
      case 'GET /ui/api/events': return json(res, 200, LOG.filter((e) => e.seq > Number(url.searchParams.get('after') ?? 0)))
      case 'GET /ui/api/timeline': return json(res, 200, { first: { seq: 1, at_ms: LOG[0].at_ms }, head: { seq: head, at_ms: LOG[head - 1].at_ms } })
      case 'GET /ui/api/password/policy': return json(res, 200, { min_length: 12, max_length: 1024, require_classes: 3, forbid_uid: true })
      case 'POST /ui/api/password':
        if (wrong >= 3) return problem(res, 429, PROBLEM.throttled, 'Too many attempts.', 120)
        if (body?.current !== 'Old-password-1') return (wrong++, problem(res, 403, PROBLEM.wrongCurrent, "That's not your current password."))
        if (String(body?.new ?? '').length < 12) return problem(res, 422, PROBLEM.policy, 'Use at least 12 characters.')
        csrf = token()
        pending = false // the change lifts a pending 'must change'
        return json(res, 204)
      case 'GET /ui/api/rights':
        {
          const self = url.searchParams.get('dn') === 'uid=maria,ou=people,dc=example,dc=org'
          return json(res, 200, { read: 'all', write: { all_except: ['entryuuid'] }, add: true, delete: true, change_own_password: self, reset_password: !self })
        }
      case 'POST /ui/api/password/reset':
        if (!String(body?.dn ?? '').startsWith('uid=')) return problem(res, 422, 'about:blank', 'dn is required')
        if (String(body?.new ?? '').length < 12) return problem(res, 422, PROBLEM.policy, 'Use at least 12 characters.')
        return json(res, 204)
      case 'GET /ui/api/cluster': return problem(res, 404, PROBLEM.notClustered, 'This server is not part of a cluster.')
    }
  })
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
  const { port } = server.address() as AddressInfo
  return {
    base: `http://127.0.0.1:${port}`,
    seen,
    failNextWith: (s: number) => void (failNext = s),
    rotateCsrf: () => void (csrf = token()), // as if the cookie were reissued elsewhere
    setPending: (p: boolean) => void (pending = p),
    expire: () => void (session = false), // the session ends (cookie expired or revoked)
    close: () => new Promise<void>((r) => server.close(() => r())),
  }
}
