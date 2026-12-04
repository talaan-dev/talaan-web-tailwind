import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { api, ApiError, forbiddenValues, passwordSchema, policyRules, PROBLEM, usingMock } from '@/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { PasswordRules } from '@/components/PasswordRules'
import { gate } from '@/components/gate'
import { useMe } from '@/lib/queries'
import { useToast } from '@/lib/use-toast'

type Field = 'current' | 'next' | 'confirm'
const LABELS: Record<Field, string> = { current: 'Current password', next: 'New password', confirm: 'Type the new password again' }
const FIELDS = Object.keys(LABELS) as Field[]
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
  const [now, setNow] = useState(() => Date.now())
  const [said, setSaid] = useState('') // polite status: the end of a throttle (M10)
  const abort = useRef<AbortController | null>(null)
  // Leaving the page abandons an in-flight change (the server may still apply it; the UI won't claim either way).
  useEffect(() => {
    abort.current = new AbortController()
    return () => abort.current?.abort()
  }, [])
  const ids = { current: useId(), next: useId(), confirm: useId(), rules: useId() }

  // After a failed submit, put the cursor where the first problem is (S2).
  const form = useRef<HTMLFormElement>(null)
  useEffect(() => {
    form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
  }, [errors])

  // Re-render each second while a throttle or lockout is counting down.
  useEffect(() => {
    if (!banner?.until) return
    const until = banner.until
    const t = setInterval(() => {
      const n = Date.now()
      setNow(n)
      if (n >= until) {
        setBanner(null) // ends the interval too
        setSaid('You can try again now.')
      }
    }, 1000)
    return () => clearInterval(t)
  }, [banner])

  const gated = gate('the password rules', mq, polq)
  if (gated || !me || !policy) return gated
  const forbidden = forbiddenValues(me.attributes)
  const rules = policyRules(policy, forbidden)
  const blocked = !!banner?.until && banner.until > now

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy || blocked) return // Enter still submits a form whose button is aria-disabled
    setSaid('')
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

  const field = (name: Field, autoComplete: string, extra?: string) => (
    <div className="space-y-1.5">
      <Label htmlFor={ids[name]}>{LABELS[name]}</Label>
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
      <p role="status" className="sr-only">{said}</p>
      {banner && (
        <p role="alert" className="mb-4 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2.5 text-sm text-destructive">
          {banner.text}
        </p>
      )}
      {FIELDS.some((k) => errors[k]) && (
        // No role=alert: focus goes to the first bad field, which reads its error; an alert would say it twice (Carl).
        <div data-error-summary className="mb-4 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2.5 text-sm">
          <p className="font-medium text-destructive">Check the highlighted fields:</p>
          <ul className="mt-1 list-disc pl-5">
            {FIELDS.filter((k) => errors[k]).map((k) => (
              <li key={k}>
                <a href={`#${ids[k]}`} className="underline underline-offset-2"
                  onClick={(e) => { e.preventDefault(); document.getElementById(ids[k])?.focus() }}>
                  {errors[k]}
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}
      <form ref={form} onSubmit={submit} noValidate className="space-y-4 rounded-xl border bg-card p-5">
        {field('current', 'current-password')}
        {field('next', 'new-password', ids.rules)}
        <PasswordRules id={ids.rules} rules={rules} value={v.next} />
        {field('confirm', 'new-password')}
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
