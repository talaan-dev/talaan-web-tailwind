import { ChevronLeft, ChevronRight, History, RotateCcw } from 'lucide-react'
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
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              onChange(null)
              // This button disappears at "now": put focus on the slider instead of <body> (S4).
              requestAnimationFrame(() => document.getElementById('as-of')?.focus())
            }}
          >
            <RotateCcw aria-hidden /> Back to now
          </Button>
        )}
      </div>
      <div className="mt-3 flex items-center gap-2">
      {/* aria-disabled at either end, not disabled: a disabled button drops focus (S4). */}
      <Button variant="outline" size="icon-sm" aria-label="Previous change" aria-disabled={seq <= first.seq}
        onClick={() => seq > first.seq && onChange(seq - 1)}><ChevronLeft aria-hidden /></Button>
      <div className="relative flex-1">
        {/* M8: ticks still ahead use muted-foreground (≥3:1); the slider's valuetext carries the "Change N of M" the counter below shows. */}
        <div aria-hidden className="pointer-events-none absolute inset-x-2 -top-1 h-2">
          {events.map((e) => (
            <span
              key={e.seq}
              className={'absolute top-0 h-2 w-px ' + (e.seq <= seq ? 'bg-tide' : 'bg-muted-foreground')}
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
          aria-valuetext={`Change ${seq - first.seq + 1} of ${span + 1}, ${now ? 'now' : when(atMs)}: ${describeAt(seq)}`}
          className="mt-1 h-6 w-full cursor-pointer accent-tide"
        />
      </div>
      <Button variant="outline" size="icon-sm" aria-label="Next change" aria-disabled={now}
        onClick={() => !now && onChange(seq + 1 >= head.seq ? null : seq + 1)}><ChevronRight aria-hidden /></Button>
      </div>
      <p className="mt-1 text-sm text-muted-foreground" aria-hidden>
        <span className="tabular">Change {seq - first.seq + 1} of {span + 1}</span>: {describeAt(seq)}
      </p>
      <p className="mt-0.5 hidden text-xs text-muted-foreground sm:block">
        Tip: focus the slider and use ← → to step one change at a time, Home and End to jump to the start or now.
      </p>
    </div>
  )
}
