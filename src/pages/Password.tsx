import { Check, Circle } from 'lucide-react'
import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { api, ApiError, forbiddenValues, passwordSchema, policyRules, PROBLEM, usingMock } from '@/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { gate } from '@/components/States'
import { useMe } from '@/lib/queries'
import { useToast } from '@/lib/toast'
import { cn } from '@/lib/utils'

type Field = 'current' | 'next' | 'confirm'
const empty = { current: '', next: '', confirm: '' }

const wait = (s: number) => (s >= 90 ? `${Math.ceil(s / 60)} minutes` : s > 60 ? 'a minute or two' : `${s} seconds`)

export function PasswordPage() {
  const mq = useMe()
  const polq = useQuery({ queryKey: ['password-policy'], queryFn: ({ signal }) => api.passwordPolicy(signal) })
  const me = mq.data
  const policy = polq.data
  const toast = useToast()
  const queries = useQueryClient()
  const navigate = useNavigate()
  const [v, setV] = useState(empty)
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({})
  const [banner, setBanner] = useState<{ text: string; until?: number } | null>(null)
  const [busy, setBusy] = useState(false)
  const [, tick] = useState(0)
  const abort = useRef<AbortController | null>(null)
  // Leaving the page abandons an in-flight change (the server may still apply it; the UI won't claim either way).
  useEffect(() => {
    abort.current = new AbortController()
    return () => abort.current?.abort()
  }, [])
  const ids = { current: useId(), next: useId(), confirm: useId(), rules: useId() }

  // Re-render each second while a throttle or lockout is counting down.
  useEffect(() => {
    if (!banner?.until) return
    const t = setInterval(() => (Date.now() > banner.until! ? setBanner(null) : tick((n) => n + 1)), 1000)
    return () => clearInterval(t)
  }, [banner])

  const gated = gate('the password rules', mq, polq)
  if (gated || !me || !policy) return gated
  const forbidden = forbiddenValues(me.attributes)
  const rules = policyRules(policy, forbidden)
  const blocked = !!banner?.until && banner.until > Date.now()

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy || blocked) return // Enter still submits a form whose button is aria-disabled
    const r = passwordSchema(policy!, forbidden).safeParse(v)
    if (!r.success) {
      setErrors(Object.fromEntries(r.error.issues.map((i) => [i.path[0], i.message])))
      return
    }
    setErrors({})
    setBusy(true)
    try {
      await api.changePassword({ current: v.current, new: v.next }, abort.current?.signal)
      setV(empty)
      setBanner(null)
      toast('Password changed')
      // The server lifts a pending 'must change' with this; refresh /me so the menu comes back.
      const wasPending = me?.must_change_password === true
      await queries.invalidateQueries({ queryKey: ['me'] })
      if (wasPending) navigate({ to: '/org' })
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return
      if (!(err instanceof ApiError)) throw err
      setV((x) => ({ ...x, current: '' }))
      const until = err.retryAfter ? Date.now() + err.retryAfter * 1000 : undefined
      if (err.type === PROBLEM.wrongCurrent) setErrors({ current: "That's not your current password. Check it and try again." })
      else if (err.type === PROBLEM.noSession) setBanner({ text: 'Your session has ended. Sign in again, then change your password.' })
      else if (err.type === PROBLEM.policy) setErrors({ next: err.detail }) // the server's rule wins over our checklist
      else if (err.type === PROBLEM.throttled)
        setBanner({ text: `Too many attempts. Wait ${wait(err.retryAfter ?? 60)}, then try again. If it keeps happening, ask an admin.`, until })
      else setBanner({ text: err.detail })
    } finally {
      setBusy(false)
    }
  }

  const field = (name: Field, label: string, autoComplete: string, extra?: string) => (
    <div className="space-y-1.5">
      <Label htmlFor={ids[name]}>{label}</Label>
      <Input
        id={ids[name]}
        type="password"
        autoComplete={autoComplete}
        value={v[name]}
        onChange={(e) => setV((x) => ({ ...x, [name]: e.target.value }))}
        aria-invalid={!!errors[name]}
        aria-describedby={[errors[name] && `${ids[name]}-err`, extra].filter(Boolean).join(' ') || undefined}
      />
      {errors[name] && <p id={`${ids[name]}-err`} className="text-sm text-destructive">{errors[name]}</p>}
    </div>
  )

  return (
    <div className="mx-auto w-full max-w-lg p-4 md:p-6">
      <h1 className="mb-1 text-2xl font-semibold">Change password</h1>
      {me.must_change_password && (
        <p role="status" className="mb-4 rounded-md bg-narra-soft px-3 py-2.5 text-sm text-foreground">
          Choose a new password to continue. Your password was reset, so the rest of Talaan opens once you've changed it.
        </p>
      )}
      <p className="mb-5 text-sm text-muted-foreground">You'll stay signed in here. Other browsers and devices will be signed out.</p>
      {banner && (
        <p role="alert" className="mb-4 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2.5 text-sm text-destructive">
          {banner.text}
        </p>
      )}
      <form onSubmit={submit} noValidate className="space-y-4 rounded-xl border bg-card p-5">
        {field('current', 'Current password', 'current-password')}
        {field('next', 'New password', 'new-password', ids.rules)}
        <ul id={ids.rules} aria-label="Password rules" className="space-y-1 text-sm">
          {rules.map((r) => {
            const ok = v.next !== '' && r.ok(v.next)
            return (
              <li key={r.id} className={cn('flex items-center gap-2', ok ? 'text-foreground' : 'text-muted-foreground')}>
                {ok ? <Check className="size-4 text-tide" aria-hidden /> : <Circle className="size-3.5" aria-hidden />}
                {r.label}
                <span className="sr-only">{ok ? '(met)' : '(not met yet)'}</span>
              </li>
            )
          })}
        </ul>
        {field('confirm', 'Type the new password again', 'new-password')}
        {/* aria-disabled, not disabled: a disabled button drops keyboard focus to <body> (S1). */}
        <Button type="submit" aria-disabled={busy || blocked} className="w-full sm:w-auto">
          {busy ? 'Changing password…' : 'Change password'}
        </Button>
      </form>
      {usingMock && (
        <p data-mock-hint className="mt-4 text-xs text-muted-foreground">
          Prototype on mock data: the current password is <code className="font-mono">Old-password-1</code>.
        </p>
      )}
    </div>
  )
}
