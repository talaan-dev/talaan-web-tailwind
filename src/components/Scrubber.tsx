import { History, RotateCcw } from 'lucide-react'
import type { DirEvent, Timeline } from '@/api'
import { Button } from '@/components/ui/button'
import { when } from '@/lib/format'

/** The time scrubber: one step per change in the log, so ←/→ walk change by change. */
export function Scrubber({
  timeline, events, seq, onChange, describeAt,
}: {
  timeline: Timeline
  events: DirEvent[]
  seq: number
  onChange: (seq: number | null) => void
  describeAt: (seq: number) => string
}) {
  const { first, head } = timeline
  const atMs = events.find((e) => e.seq === seq)?.at_ms ?? head.at_ms
  const now = seq >= head.seq
  const span = Math.max(1, head.seq - first.seq)
  return (
    <div className="border-t border-border bg-card px-4 pt-3 pb-4 md:px-6">
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
        <div className="min-w-0">
          <label htmlFor="as-of" className="flex items-center gap-1.5 text-sm text-muted-foreground">
            <History className="size-4 text-tide" aria-hidden />
            Show the org as of
          </label>
          <output htmlFor="as-of" className="block font-heading text-xl font-semibold text-tide md:text-2xl">
            {now ? `Now · ${when(atMs)}` : when(atMs)}
          </output>
        </div>
        {!now && (
          <Button variant="outline" size="sm" onClick={() => onChange(null)}>
            <RotateCcw aria-hidden /> Back to now
          </Button>
        )}
      </div>
      <div className="relative mt-3">
        <div aria-hidden className="pointer-events-none absolute inset-x-2 -top-1 h-2">
          {events.map((e) => (
            <span
              key={e.seq}
              className={'absolute top-0 h-2 w-px ' + (e.seq <= seq ? 'bg-tide' : 'bg-border')}
              style={{ left: `${((e.seq - first.seq) / span) * 100}%` }}
            />
          ))}
        </div>
        <input
          id="as-of"
          type="range"
          min={first.seq}
          max={head.seq}
          step={1}
          value={seq}
          onChange={(ev) => {
            const v = Number(ev.target.value)
            onChange(v >= head.seq ? null : v)
          }}
          aria-valuetext={`${now ? 'Now' : when(atMs)}: ${describeAt(seq)}`}
          className="mt-1 h-6 w-full cursor-pointer accent-tide"
        />
      </div>
      <p className="mt-1 truncate text-sm text-muted-foreground" aria-hidden>
        Change {seq - first.seq + 1} of {span + 1}: {describeAt(seq)}
      </p>
    </div>
  )
}
