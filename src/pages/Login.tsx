import { useQueryClient } from '@tanstack/react-query'
import { useRouter } from '@tanstack/react-router'
import { useId, useState, type FormEvent } from 'react'
import { z } from 'zod/mini'
import { api, ApiError, PROBLEM, safeNext, usingMock } from '@/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

const schema = z.object({
  username: z.string().check(z.trim(), z.minLength(1, 'Enter your username.'), z.maxLength(256)),
  password: z.string().check(z.minLength(1, 'Enter your password.'), z.maxLength(1024)),
})

export function LoginPage() {
  const router = useRouter()
  const queries = useQueryClient()
  const ids = { user: useId(), pass: useId(), err: useId() }
  const [error, setError] = useState<string | null>(null)
  // Which field(s) the error is about (M5): a missing username is one field; wrong credentials are
  // both, since the message deliberately doesn't say which one was wrong.
  const [badField, setBadField] = useState<'username' | 'password' | 'both' | null>(null)
  const [busy, setBusy] = useState(false)
  // Sent here because a working session ended (S8), not on a first visit: see the API client.
  const expired = new URLSearchParams(location.search).get('expired') === '1'

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (busy) return // Enter still submits while the button is aria-disabled (S1)
    const form = e.currentTarget
    const r = schema.safeParse({ username: new FormData(form).get('username'), password: new FormData(form).get('password') })
    if (!r.success) {
      const field = r.error.issues[0]!.path[0] === 'password' ? 'password' : 'username'
      setError(r.error.issues[0]!.message)
      setBadField(field)
      form.querySelector<HTMLInputElement>(`[name="${field}"]`)?.focus()
      return
    }
    setBusy(true)
    setError(null)
    setBadField(null)
    try {
      const { mustChange } = await api.login(r.data)
      queries.clear() // nothing from a previous user survives a sign-in
      // Router navigation (pushState) only: a safeNext path can never become javascript: or another origin.
      // A pending 'must change' comes first; otherwise back to where you were going (safe paths only).
      router.history.push(mustChange ? '/ui/me/password' : safeNext(new URLSearchParams(location.search).get('next')))
    } catch (err) {
      if (!(err instanceof ApiError)) throw err
      ;(e.target as HTMLFormElement).password.value = ''
      setBadField('both')
      setError(
        err.type === PROBLEM.invalidCredentials ? "That username and password don't match. Check both and try again."
        : err.type === PROBLEM.throttled
          ? `Too many attempts. Wait ${Math.ceil((err.retryAfter ?? 60) / 60)} minute(s), then try again. If it keeps happening, ask an admin.`
        : err.detail,
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="grid min-h-dvh place-items-center p-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex items-center gap-2">
          <span aria-hidden className="grid size-9 place-items-center rounded-md bg-primary font-heading text-lg font-bold text-primary-foreground">t</span>
          <span className="font-heading text-xl font-semibold">Talaan</span>
        </div>
        <h1 className="mb-4 text-2xl font-semibold">Sign in</h1>
        {expired && !error && (
          <p role="alert" className="mb-4 rounded-md border border-tide/40 bg-tide-soft px-3 py-2.5 text-sm text-foreground">
            Your session has ended. Sign in again.
          </p>
        )}
        {error && <p id={ids.err} role="alert" className="mb-4 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2.5 text-sm text-destructive">{error}</p>}
        <form onSubmit={submit} noValidate className="space-y-4 rounded-xl border bg-card p-5">
          <div className="space-y-1.5">
            <Label htmlFor={ids.user}>Username</Label>
            <Input id={ids.user} name="username" autoComplete="username" autoCapitalize="none" spellCheck={false} required
              aria-invalid={badField === 'username' || badField === 'both'}
              aria-describedby={badField === 'username' || badField === 'both' ? ids.err : undefined} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor={ids.pass}>Password</Label>
            <Input id={ids.pass} name="password" type="password" autoComplete="current-password" required
              aria-invalid={badField === 'password' || badField === 'both'}
              aria-describedby={badField === 'password' || badField === 'both' ? ids.err : undefined} />
          </div>
          <Button type="submit" aria-disabled={busy} className="w-full">{busy ? 'Signing in…' : 'Sign in'}</Button>
        </form>
        {usingMock && <p data-mock-hint className="mt-4 text-xs text-muted-foreground">Prototype: sign in as <code>maria</code> or <code>carla</code> with <code>Old-password-1</code>.</p>}
      </div>
    </main>
  )
}
