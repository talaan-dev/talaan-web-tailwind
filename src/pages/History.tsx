import { Link } from '@tanstack/react-router'
import { useMemo } from 'react'
import { describe, namesOf } from '@/lib/describe'
import { normDn } from '@/lib/dn'
import { rdnValue, when } from '@/lib/format'
import { useEvents } from '@/lib/queries'
import { gate } from '@/components/gate'
import { Empty } from '@/components/States'

export function HistoryPage() {
  const q = useEvents()
  const data = q.data
  const desc = data ?? []
  const asc = useMemo(() => [...(data ?? [])].reverse(), [data])
  const names = useMemo(() => namesOf(asc), [asc])
  const blocked = gate('the history', q)
  if (blocked) return blocked
  return (
    <div className="mx-auto w-full max-w-3xl p-4 md:p-6">
      <h1 className="mb-1 text-2xl font-semibold">History</h1>
      <p className="mb-5 text-sm text-muted-foreground">Every change to the directory, newest first. Open any point to see the org as it was.</p>
      {!desc.length && <Empty title="No changes yet.">Every change to the directory will be listed here.</Empty>}
      <ol className="space-y-2">
        {desc.map((e) => (
          <li key={e.seq} className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border bg-card px-4 py-3">
            <span className="tabular w-12 text-sm text-muted-foreground">#{e.seq}</span>
            <span className="min-w-0 flex-1">
              <span className="block">{describe(e, asc, names)}</span>
              <span className="tabular block text-xs text-muted-foreground">{when(e.at_ms)} · by {names.get(normDn(e.actor)) ?? rdnValue(e.actor)}</span>
            </span>
            <Link to="/org" search={{ asOf: e.seq }} className="text-sm font-medium text-tide underline-offset-4 hover:underline">
              Show org as of this<span className="sr-only"> (change #{e.seq})</span>
            </Link>
          </li>
        ))}
      </ol>
    </div>
  )
}
