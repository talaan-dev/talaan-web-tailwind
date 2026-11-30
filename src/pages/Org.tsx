import { useMemo } from 'react'
import { OrgCanvas } from '@/components/OrgCanvas'
import { Scrubber } from '@/components/Scrubber'
import { describe, namesOf } from '@/lib/describe'
import { useProfile } from '@/lib/profile'
import { useEvents, usePeople, useTimeline } from '@/lib/queries'

export function OrgPage({ asOf, setAsOf }: { asOf: number | null; setAsOf: (seq: number | null) => void }) {
  const timeline = useTimeline().data
  const eventsDesc = useEvents().data
  const events = useMemo(() => [...(eventsDesc ?? [])].reverse(), [eventsDesc])
  const names = useMemo(() => namesOf(events), [events])
  // Ask for the requested point at once (no flash of today's org while the timeline loads); clamp when known.
  const seq = asOf == null ? null : timeline ? Math.max(timeline.first.seq, Math.min(asOf, timeline.head.seq)) : asOf
  const people = usePeople(seq).data
  const nowPeople = usePeople().data
  const current = useMemo(() => new Set((nowPeople ?? []).map((p) => p.dn)), [nowPeople])
  const { open } = useProfile()
  const past = seq != null

  if (!timeline || !people) return <p className="p-6 text-muted-foreground">Loading the org…</p>
  const shown = seq ?? timeline.head.seq
  const describeAt = (s: number) => {
    const e = events.find((x) => x.seq === s)
    return e ? describe(e, events, names) : ''
  }
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-wrap items-baseline justify-between gap-2 px-4 pt-4 pb-3 md:px-6">
        <h1 className="text-2xl font-semibold">Who reports to whom</h1>
        <p className="text-sm text-muted-foreground">
          <span className="tabular">{people.length}</span> people · drag to pan, scroll to zoom, arrow keys to move
        </p>
      </div>
      {past && (
        <p role="status" className="mx-4 mb-2 rounded-md bg-tide-soft px-3 py-2 text-sm text-tide md:mx-6">
          You're viewing the past. Changes are off until you go back to now.
        </p>
      )}
      <OrgCanvas entries={people} current={current} past={past} onOpen={(dn) => open(dn, seq)} />
      <Scrubber timeline={timeline} events={events} seq={shown} onChange={setAsOf} describeAt={describeAt} />
    </div>
  )
}
