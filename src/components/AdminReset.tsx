import { useQuery } from '@tanstack/react-query'
import { Check, Circle, Copy, KeyRound, RefreshCw } from 'lucide-react'
import { useId, useState, type FormEvent } from 'react'
import { api, ApiError, charCount, first, forbiddenValues, policyRules, PROBLEM, type Entry } from '@/api'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { generatePassword } from '@/lib/generate'
import { useToast } from '@/lib/toast'
import { cn } from '@/lib/utils'

type Step = 'confirm' | 'choose' | 'done'

/** Admin reset of someone else's password. The password lives only in this component's state and
 *  is wiped when the dialog closes: never stored, cached, logged or sent anywhere but the reset call. */
export function AdminReset({ entry, mustChange: offerMustChange }: { entry: Entry; mustChange: boolean }) {
  const name = first(entry, 'cn')
  const firstName = name.split(' ')[0]
  const forbidden = forbiddenValues(entry.attributes) // the person being reset, not the admin
  const policy = useQuery({ queryKey: ['password-policy'], queryFn: ({ signal }) => api.passwordPolicy(signal) }).data
  const toast = useToast()
  const [open, setOpen] = useState(false)
  const [step, setStep] = useState<Step>('confirm')
  const [pw, setPw] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  // Unchecked in 0.6.0 (Kyle): measured in talaan-e2e#8, nslcd refuses a marked user and SSSD lets
  // them in silently, so neither prompts. Checked by default comes with 0.7.0.
  const [mustChange, setMustChange] = useState(false)
  const ids = { pw: useId(), rules: useId(), shown: useId() }
  const rules = policy ? policyRules(policy, forbidden) : []

  const close = () => {
    setOpen(false)
    setStep('confirm')
    setPw('')
    setError(null)
    setCopied(false)
    setMustChange(false)
  }

  function regenerate() {
    if (!policy) return
    const p = generatePassword(policy, forbidden)
    setPw(p ?? '')
    setError(p ? null : "Couldn't generate a password that meets this server's rules. Type one yourself.")
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    const failed = rules.find((r) => !r.ok(pw))
    if (failed) return setError(`The password must meet: ${failed.label.toLowerCase()}.`)
    if (charCount(pw) > policy!.max_length) return setError(`The password can have at most ${policy!.max_length} characters.`)
    setBusy(true)
    setError(null)
    try {
      await api.reset({ dn: entry.dn, new: pw, ...(offerMustChange ? { must_change: mustChange } : {}) })
      setStep('done')
      toast(`Password reset for ${name}`)
    } catch (err) {
      if (!(err instanceof ApiError)) throw err
      setError(
        err.type === PROBLEM.forbidden ? "You don't have permission to reset this password."
        : err.type === PROBLEM.policy ? err.detail // the server's policy has the last word
        : err.detail,
      )
    } finally {
      setBusy(false)
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(pw)
      setCopied(true)
    } catch {
      // No clipboard access (e.g. plain http): select it so Ctrl C works.
      const el = document.getElementById(ids.shown) as HTMLInputElement | null
      el?.select()
    }
  }

  return (
    <>
      <Button variant="outline" size="sm" className="w-fit" onClick={() => setOpen(true)}>
        <KeyRound aria-hidden /> Reset password
      </Button>
      <Dialog open={open} onOpenChange={(o) => !o && close()}>
        <DialogContent className="sm:max-w-md">
          {step === 'confirm' && (
            <>
              <DialogHeader>
                <DialogTitle>Reset {name}'s password?</DialogTitle>
                <DialogDescription>
                  {firstName} will need the new password to sign in, and is signed out everywhere. The reset is recorded
                  with your name.
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <Button variant="outline" onClick={close}>Cancel</Button>
                <Button
                  onClick={() => {
                    if (!policy) return // aria-disabled until the policy has loaded
                    regenerate()
                    setStep('choose')
                  }}
                  aria-disabled={!policy}
                >
                  Continue
                </Button>
              </DialogFooter>
            </>
          )}
          {step === 'choose' && (
            <form onSubmit={submit} noValidate>
              <DialogHeader>
                <DialogTitle>New password for {name}</DialogTitle>
                <DialogDescription>Use the generated one, or type your own.</DialogDescription>
              </DialogHeader>
              <div className="my-4 space-y-2">
                <Label htmlFor={ids.pw}>Temporary password</Label>
                <div className="flex gap-2">
                  <Input
                    id={ids.pw}
                    value={pw}
                    onChange={(e) => setPw(e.target.value)}
                    autoComplete="off"
                    spellCheck={false}
                    className="font-mono"
                    aria-invalid={!!error}
                    aria-describedby={[ids.rules, error && `${ids.pw}-err`].filter(Boolean).join(' ')}
                  />
                  <Button type="button" variant="outline" size="icon" aria-label="Generate another"
                    onClick={regenerate}>
                    <RefreshCw aria-hidden />
                  </Button>
                </div>
                <ul id={ids.rules} aria-label="Password rules" className="space-y-1 text-sm">
                  {rules.map((r) => {
                    const ok = pw !== '' && r.ok(pw)
                    return (
                      <li key={r.id} className={cn('flex items-center gap-2', ok ? 'text-foreground' : 'text-muted-foreground')}>
                        {ok ? <Check className="size-4 text-tide" aria-hidden /> : <Circle className="size-3.5" aria-hidden />}
                        {r.label}
                        <span className="sr-only">{ok ? '(met)' : '(not met yet)'}</span>
                      </li>
                    )
                  })}
                </ul>
                {error && <p id={`${ids.pw}-err`} role="alert" className="text-sm text-destructive">{error}</p>}
                {/* Only when the server supports it (a /me feature flag): never offered as a promise it can't keep. */}
                {offerMustChange && (
                  <div className="pt-1">
                    <label className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={mustChange}
                        onChange={(e) => setMustChange(e.target.checked)}
                        aria-describedby={`${ids.pw}-mc-hint`}
                        className="size-4 accent-primary"
                      />
                      Make {firstName} choose a new password at the next sign-in
                    </label>
                    {/* Kyle's final wording, from Carl's client test (talaan-e2e#8). */}
                    <p id={`${ids.pw}-mc-hint`} className="mt-1 ml-6 text-xs text-muted-foreground">
                      Turn on for people who sign in through this web UI. Some Linux sign-in setups (nslcd) can't log the
                      person in until they change their password here; SSSD lets them in without asking.
                    </p>
                  </div>
                )}
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={close}>Cancel</Button>
                <Button type="submit" aria-disabled={busy}>{busy ? 'Resetting…' : 'Reset password'}</Button>
              </DialogFooter>
            </form>
          )}
          {step === 'done' && (
            <>
              <DialogHeader>
                <DialogTitle>Password reset for {name}</DialogTitle>
                <DialogDescription>
                  Give it to {firstName} through a safe channel, such as in person or a password manager. It won't be shown
                  again.{' '}
                  {offerMustChange && mustChange
                    ? `${firstName} will be asked to choose a new one at the next sign-in.`
                    : `Until ${firstName} changes it, you know their password: ask them to change it after signing in.`}
                </DialogDescription>
              </DialogHeader>
              <div className="my-4 flex gap-2">
                <Input id={ids.shown} readOnly value={pw} aria-label="The new temporary password" className="font-mono"
                  onFocus={(e) => e.currentTarget.select()} />
                <Button type="button" variant="outline" onClick={copy}>
                  {copied ? <Check aria-hidden /> : <Copy aria-hidden />} {copied ? 'Copied' : 'Copy'}
                </Button>
              </div>
              <p className="-mt-2 mb-4 text-xs text-muted-foreground">After pasting it, clear your clipboard (and clipboard history, if you use it).</p>
              <DialogFooter>
                <Button onClick={close}>Done</Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}
