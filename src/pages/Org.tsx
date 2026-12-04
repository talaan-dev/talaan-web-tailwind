import { useMemo } from 'react'
import { OrgCanvas } from '@/components/OrgCanvas'
import { gate } from '@/components/gate'
import { Empty } from '@/components/States'
import { Scrubber } from '@/components/Scrubber'
import { describe, namesOf } from '@/lib/describe'
import { useProfile } from '@/lib/use-profile'
import { useCanReadFeed, useEvents, useMe, usePeople, useTimeline } from '@/lib/queries'

export function OrgPage({ asOf, setAsOf }: { asOf: number | null; setAsOf: (seq: number | null) => void }) {
  // Time travel needs the change feed, which only directory managers and the configured admin may
  // read (Kyle, 0.6.0). Everyone else gets the org as of now; per-reader history comes in 0.7.0.
  const mq = useMe()
  const canTravel = useCanReadFeed()
  const tq = useTimeline()
  const eq = useEvents()
  const timeline = tq.data
  const eventsDesc = eq.data
  const events = useMemo(() => [...(eventsDesc ?? [])].reverse(), [eventsDesc])
  const names = useMemo(() => namesOf(events), [events])
  // Ask for the requested point at once (no flash of today's org while the timeline loads); clamp when known.
  const seq = asOf == null || !canTravel ? null : timeline ? Math.max(timeline.first.seq, Math.min(asOf, timeline.head.seq)) : asOf
  const pq = usePeople(seq)
  const people = pq.data
  const nowPeople = usePeople().data
  const current = useMemo(() => new Set((nowPeople ?? []).map((p) => p.dn)), [nowPeople])
  const { open } = useProfile()
  const past = seq != null

  const blocked = canTravel ? gate('the org', mq, tq, eq, pq) : gate('the org', mq, pq)
  if (blocked || !people || (canTravel && !timeline)) return blocked
  const shown = seq ?? timeline?.head.seq ?? 0
  const describeAt = (s: number) => {
    const e = events.find((x) => x.seq === s)
    return e ? describe(e, events, names) : ''
  }
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-wrap items-baseline justify-between gap-2 px-4 pt-4 pb-3 md:px-6">
        <h1 className="text-2xl font-semibold">Who reports to whom</h1>
        <p className="text-sm text-muted-foreground">
          <span className="tabular">{people.length}</span> people{!canTravel && ' now'} · drag or use the move buttons to pan, scroll or pinch to zoom; arrow keys move through the tree
        </p>
      </div>
      {past && (
        <p role="status" className="mx-4 mb-2 rounded-md bg-tide-soft px-3 py-2 text-sm text-tide md:mx-6">
          You're viewing the past. Changes are off until you go back to now.
        </p>
      )}
      {people.length ? (
        <OrgCanvas entries={people} current={current} past={past} onOpen={(dn) => open(dn, seq)} />
      ) : (
        <div className="flex-1 p-4 md:p-6">
          <Empty title={past ? 'No one was in the directory at this point.' : 'No one is in the directory yet.'}>
            {past ? 'Move the slider later in time to see people.' : 'People appear here once they are added, with a manager to show who reports to whom.'}
          </Empty>
        </div>
      )}
      {canTravel && timeline && <Scrubber timeline={timeline} events={events} seq={shown} onChange={setAsOf} describeAt={describeAt} />}
    </div>
  )
}
