import { ApiError, PROBLEM, type ClusterStatus, type DirEvent, type Rights, type Entry, type Me, type PasswordPolicy, type Timeline } from './types'

/** Every /ui/api call the client makes. contract.test.ts checks these against docs/API-NEEDS.md. */
export const ENDPOINTS = [
  'POST /ui/api/session',
  'DELETE /ui/api/session',
  'GET /ui/api/me',
  'GET /ui/api/search',
  'GET /ui/api/history',
  'GET /ui/api/events',
  'GET /ui/api/timeline',
  'GET /ui/api/rights',
  'GET /ui/api/password/policy',
  'POST /ui/api/password',
  'POST /ui/api/password/reset',
  'GET /ui/api/cluster',
] as const
type Endpoint = (typeof ENDPOINTS)[number]

const PEOPLE = '(objectClass=person)'
const GROUPS = '(|(objectClass=groupOfNames)(objectClass=groupOfUniqueNames)(objectClass=posixGroup))'

/** Post-login destination: talaan-web's safe_next rule (a path under /ui/, no "/ui//", no backslash),
 *  plus a same-origin check on the parsed URL. Callers navigate with the router, never location.href. */
export function safeNext(raw: string | null | undefined, origin = location.origin): string {
  const fallback = '/ui/'
  if (!raw || !raw.startsWith('/ui/') || raw.startsWith('/ui//') || raw.includes('\\')) return fallback
  try {
    const u = new URL(raw, origin)
    if (u.origin !== origin || !u.pathname.startsWith('/ui/') || u.pathname.startsWith('/ui/api/') || u.pathname === '/ui/login')
      return fallback
    return u.pathname + u.search
  } catch {
    return fallback
  }
}

type Opts = {
  base?: string // tests point this at the stub server; the app uses same-origin relative URLs
  fetch?: typeof fetch
  onNoSession?: (next: string, expired: boolean) => void
  onChangeRequired?: () => void
}

export function createHttpApi(opts: Opts = {}) {
  const base = opts.base ?? ''
  const doFetch = opts.fetch ?? ((...a: Parameters<typeof fetch>) => fetch(...a))
  const onNoSession =
    opts.onNoSession ??
    ((next: string, expired: boolean) =>
      location.pathname !== '/ui/login' &&
      location.assign(`/ui/login?next=${encodeURIComponent(next)}${expired ? '&expired=1' : ''}`))
  // A pending 'must change' sends you to the form (a fixed internal path: no redirect to abuse).
  const onChangeRequired =
    opts.onChangeRequired ?? (() => location.pathname !== '/ui/me/password' && location.assign('/ui/me/password'))
  let csrf: string | null = null // memory only: never stored
  // A session worked in this page (a /me succeeded): a later no-session means it ended (S8), and the
  // sign-in page says so. A first visit without a cookie isn't 'expired'.
  let hadSession = false

  // No retries in here: a POST that failed may still have happened. Queries retry in the QueryClient, GETs only.
  type CallOpts = { query?: Record<string, string | number | undefined>; body?: unknown; signal?: AbortSignal }

  /** The CSRF token is derived from the session cookie, so it rotates whenever the cookie is reissued. */
  async function refreshCsrf(signal?: AbortSignal) {
    csrf = (await call<Me>('GET /ui/api/me', { signal })).csrf
  }
  /** After sign-in or a password change: take the new token from the answer if the server sends it, else ask /me. */
  async function afterCookieReissue(res: unknown, signal?: AbortSignal) {
    const t = (res as { csrf?: unknown } | undefined)?.csrf
    if (typeof t === 'string') csrf = t
    else await refreshCsrf(signal)
  }

  // A write refused with 403 csrf was not applied, so it is safe to refresh the token once and retry once.
  async function write<T>(ep: Endpoint, o: CallOpts): Promise<T> {
    try {
      return await call<T>(ep, o)
    } catch (e) {
      if (!(e instanceof ApiError) || e.type !== PROBLEM.csrf) throw e
      await refreshCsrf(o.signal)
      return call<T>(ep, o)
    }
  }

  async function call<T>(ep: Endpoint, o: CallOpts = {}): Promise<T> {
    const [method, path] = ep.split(' ') as [string, string]
    const qs = new URLSearchParams()
    for (const [k, v] of Object.entries(o.query ?? {})) if (v !== undefined) qs.set(k, String(v))
    const headers: Record<string, string> = { accept: 'application/json' }
    if (o.body !== undefined) headers['content-type'] = 'application/json'
    if (method !== 'GET' && csrf) headers['x-csrf-token'] = csrf
    const res = await doFetch(`${base}${path}${qs.size ? `?${qs}` : ''}`, {
      method,
      headers,
      credentials: 'same-origin',
      body: o.body === undefined ? undefined : JSON.stringify(o.body),
      signal: o.signal,
      cache: 'no-store',
    })
    if (res.ok) return (res.status === 204 ? undefined : await res.json()) as T
    const err = await problem(res)
    if (err.type === PROBLEM.noSession) {
      csrf = null
      onNoSession(typeof location === 'undefined' ? '/ui/' : safeNext(location.pathname + location.search), hadSession) // not reset: parallel 401s must all say 'expired'
    }
    if (err.type === PROBLEM.passwordChangeRequired) onChangeRequired()
    throw err
  }

  const search = (filter: string, asOf?: number, signal?: AbortSignal) =>
    call<Entry[]>('GET /ui/api/search', { query: { filter, asOf }, signal })

  return {
    /** Resolves to whether the user must choose a new password before anything else. */
    async login(body: { username: string; password: string }): Promise<{ mustChange: boolean }> {
      csrf = null
      const res = await call<{ csrf?: string; must_change_password?: boolean } | undefined>('POST /ui/api/session', { body })
      await afterCookieReissue(res)
      return { mustChange: res?.must_change_password === true }
    },
    /** A write like any other: a stale token (password changed in another tab) gets one refresh and
     *  retry. The token is forgotten only once the session is really gone; on failure it throws, so
     *  the UI never shows "signed out" while the cookie still works (Carl). */
    async logout(): Promise<void> {
      try {
        await write<void>('DELETE /ui/api/session', {})
      } catch (e) {
        if (!(e instanceof ApiError && e.type === PROBLEM.noSession)) throw e // no session: already signed out
      }
      csrf = null
      hadSession = false // signing out on purpose is not 'expired'
    },
    async me(signal?: AbortSignal): Promise<Me> {
      const me = await call<Me>('GET /ui/api/me', { signal })
      csrf = me.csrf
      hadSession = true
      return me
    },
    search: (o: { asOf?: number } = {}, signal?: AbortSignal) => search(PEOPLE, o.asOf, signal),
    groups: (o: { asOf?: number } = {}, signal?: AbortSignal) => search(GROUPS, o.asOf, signal),
    history: (dn: string, signal?: AbortSignal) => call<DirEvent[]>('GET /ui/api/history', { query: { dn }, signal }),
    async events(signal?: AbortSignal): Promise<DirEvent[]> {
      // shortcut: one page of 1000; page with `after` once directories have longer logs.
      const asc = await call<DirEvent[]>('GET /ui/api/events', { query: { after: 0, limit: 1000 }, signal })
      return asc.reverse()
    },
    timeline: (signal?: AbortSignal) => call<Timeline>('GET /ui/api/timeline', { signal }),
    passwordPolicy: (signal?: AbortSignal) => call<PasswordPolicy>('GET /ui/api/password/policy', { signal }),
    async changePassword(body: { current: string; new: string }, signal?: AbortSignal): Promise<void> {
      await afterCookieReissue(await write<unknown>('POST /ui/api/password', { body, signal }), signal)
    },
    /** Admin reset of someone else's password. The new password is sent once and never kept. */
    reset: (body: { dn: string; new: string; must_change?: boolean }, signal?: AbortSignal) =>
      write<void>('POST /ui/api/password/reset', { body, signal }),
    /** What the signed-in user may do to one entry (core's rights()). The server still checks every call. */
    rights: (dn: string, signal?: AbortSignal) => call<Rights>('GET /ui/api/rights', { query: { dn }, signal }),
    cluster: (signal?: AbortSignal) => call<ClusterStatus>('GET /ui/api/cluster', { signal }),
  }
}

async function problem(res: Response): Promise<ApiError> {
  const ra = Number(res.headers.get('retry-after'))
  const retryAfter = Number.isFinite(ra) && ra > 0 ? ra : undefined
  if ((res.headers.get('content-type') ?? '').includes('json')) {
    try {
      const p = (await res.json()) as { type?: unknown; detail?: unknown; title?: unknown }
      const detail = typeof p.detail === 'string' ? p.detail : typeof p.title === 'string' ? p.title : res.statusText
      return new ApiError(res.status, typeof p.type === 'string' ? p.type : 'about:blank', detail, retryAfter)
    } catch {
      /* fall through: a broken body is just an unknown error */
    }
  }
  return new ApiError(res.status, 'about:blank', `The server answered ${res.status}. Try again in a moment.`, retryAfter)
}

export type Api = ReturnType<typeof createHttpApi>
