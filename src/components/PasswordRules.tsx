import { Check, Circle } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { policyRules } from '@/api'
import { cn } from '@/lib/utils'

/** The password checklist, plus a polite "N of M rules met" for screen readers (S3). The status
 *  element is there from the first render (late live regions aren't announced), speaks only once
 *  typing pauses, and stays silent while the field is empty. */
export function PasswordRules({ id, rules, value }: { id: string; rules: ReturnType<typeof policyRules>; value: string }) {
  const met = value === '' ? 0 : rules.filter((r) => r.ok(value)).length
  const [said, setSaid] = useState('')
  useEffect(() => {
    const t = setTimeout(() => setSaid(value === '' ? '' : `${met} of ${rules.length} rules met`), 800)
    return () => clearTimeout(t)
  }, [value, met, rules.length])
  return (
    <>
      <ul id={id} aria-label="Password rules" className="space-y-1 text-sm">
        {rules.map((r) => {
          const ok = value !== '' && r.ok(value)
          return (
            <li key={r.id} className={cn('flex items-center gap-2', ok ? 'text-foreground' : 'text-muted-foreground')}>
              {ok ? <Check className="size-4 text-tide" aria-hidden /> : <Circle className="size-3.5" aria-hidden />}
              {r.label}
              <span className="sr-only">{ok ? '(met)' : '(not met yet)'}</span>
            </li>
          )
        })}
      </ul>
      <p role="status" className="sr-only">{said}</p>
    </>
  )
}
