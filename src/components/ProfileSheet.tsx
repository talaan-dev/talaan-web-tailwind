import { m } from 'motion/react'
import { History } from 'lucide-react'
import { first, type Entry } from '@/api'
import { AdminReset } from '@/components/AdminReset'
import { Avatar } from '@/components/Avatar'
import { gate } from '@/components/gate'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { describe, namesOf } from '@/lib/describe'
import { normDn, sameDn } from '@/lib/dn'
import { rdnValue, when } from '@/lib/format'
import { useProfile } from '@/lib/use-profile'
import { useQuery } from '@tanstack/react-query'
import { api } from '@/api'
import { useEvents, useHistory, useMe, usePeople } from '@/lib/queries'
import { cn } from '@/lib/utils'

/** A person's details, as of now or a past point. Used by the sheet and the Me page. */
export function PersonDetails({ entry, people, seq, onOpen }: {
  entry: Entry
  people: Entry[]
  seq: number | null
  onOpen: (dn: string) => void
}) {
  // Describe each change against this person's own history, which everyone allowed to read the
  // entry gets; the change feed is managers-only, so it only adds names when we have it.
  const events = useEvents().data ?? []
  const history = useHistory(entry.dn).data ?? []
  const names = new Map([...namesOf(events), ...people.map((p) => [normDn(p.dn), first(p, 'cn')] as const)])
  const manager = first(entry, 'manager')
  const reports = people.filter((p) => sameDn(first(p, 'manager'), entry.dn))
  const groups = entry.attributes.memberOf ?? []
  const link = (dn: string) => (
    <button type="button" onClick={() => onOpen(dn)} className="rounded-sm text-left font-medium text-primary underline-offset-4 hover:underline">
      {names.get(normDn(dn)) ?? rdnValue(dn)}
    </button>
  )
  return (
    <div className="space-y-6">
      <dl className="grid grid-cols-1 gap-x-4 text-sm sm:grid-cols-[8rem_1fr] sm:gap-y-2.5 [&>dd]:mb-2.5 sm:[&>dd]:mb-0">
        <dt className="text-muted-foreground">Username</dt><dd className="font-mono">{first(entry, 'uid')}</dd>
        <dt className="text-muted-foreground">Email</dt><dd className="[overflow-wrap:anywhere]">{first(entry, 'mail')}</dd>
        <dt className="text-muted-foreground">Department</dt><dd>{first(entry, 'departmentNumber') || '—'}</dd>
        <dt className="text-muted-foreground">Manager</dt><dd>{manager ? link(manager) : 'No manager'}</dd>
      </dl>
      <section aria-labelledby="reports-h">
        <h3 id="reports-h" className="mb-2 text-sm font-semibold">Direct reports</h3>
        {reports.length ? (
          <ul className="flex flex-wrap gap-2">
            {reports.map((r) => <li key={r.dn}>{link(r.dn)}</li>)}
          </ul>
        ) : <p className="text-sm text-muted-foreground">No one reports to {first(entry, 'cn').split(' ')[0]}.</p>}
      </section>
      <section aria-labelledby="groups-h">
        <h3 id="groups-h" className="mb-2 text-sm font-semibold">Groups</h3>
        {groups.length ? (
          <ul className="flex flex-wrap gap-1.5">
            {groups.map((g) => <li key={g} className="rounded-full bg-secondary px-2.5 py-0.5 text-sm">{rdnValue(g)}</li>)}
          </ul>
        ) : <p className="text-sm text-muted-foreground">Not in any group.</p>}
      </section>
      <section aria-labelledby="hist-h">
        <h3 id="hist-h" className="mb-2 flex items-center gap-1.5 text-sm font-semibold"><History className="size-4 text-tide" aria-hidden /> History</h3>
        <ol className="relative space-y-3 border-l-2 border-tide/30 pl-4">
          {[...history].reverse().map((e) => {
            const later = seq != null && e.seq > seq
            return (
              <li key={e.seq} className={cn('relative text-sm', later && 'opacity-60')}>
                <span aria-hidden className={cn('absolute top-1.5 -left-[1.4rem] size-2.5 rounded-full', later ? 'bg-border' : 'bg-tide')} />
                <p>{describe(e, history, names)}</p>
                <p className="tabular text-xs text-muted-foreground">
                  {when(e.at_ms)} · by {names.get(normDn(e.actor)) ?? rdnValue(e.actor)}{later ? ' · after this point' : ''}
                </p>
              </li>
            )
          })}
        </ol>
      </section>
    </div>
  )
}

export function ProfileSheet() {
  const { state, open, close } = useProfile()
  const me = useMe().data
  // Per-person rights decide the reset button (a delegated helpdesk may reset without being admin).
  const canAct = !!state.dn && state.seq == null && state.dn !== me?.dn
  const rights = useQuery({ queryKey: ['rights', state.dn], queryFn: ({ signal }) => api.rights(state.dn!, signal), enabled: canAct }).data
  const pq = usePeople(state.seq)
  const people = pq.data ?? []
  const entry = people.find((p) => sameDn(p.dn, state.dn ?? undefined))
  const events = useEvents().data ?? []
  const atMs = events.find((e) => e.seq === state.seq)?.at_ms
  return (
    <Sheet open={!!state.dn} onOpenChange={(o) => !o && close()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-md">
        {pq.isPending || pq.isError ? (
          <>
            <SheetHeader className="sr-only">
              <SheetTitle>Profile</SheetTitle>
              <SheetDescription>Loading this person's details</SheetDescription>
            </SheetHeader>
            {gate("this person's details", pq)}
          </>
        ) : entry ? (
          <>
            <SheetHeader className="gap-3">
              <m.span layoutId={`avatar-${entry.dn}`} className="w-fit">
                <Avatar name={first(entry, 'cn')} className="size-16 text-xl" />
              </m.span>
              <div>
                <SheetTitle className="font-heading text-2xl">{first(entry, 'cn')}</SheetTitle>
                <SheetDescription>{first(entry, 'title')}</SheetDescription>
              </div>
              {state.seq != null && atMs && (
                <p className="tabular w-fit rounded-full bg-tide-soft px-3 py-1 text-sm text-tide">As of {when(atMs)}</p>
              )}
              {/* From rights(), never "is admin"; not on your own profile, never in the past. The server checks again. */}
              {canAct && rights?.reset_password && <AdminReset entry={entry} mustChange={!!me?.features?.must_change_at_next_login} />}
            </SheetHeader>
            <div className="px-4 pb-6">
              <PersonDetails entry={entry} people={people} seq={state.seq} onOpen={(dn) => open(dn, state.seq)} />
            </div>
          </>
        ) : (
          <SheetHeader>
            <SheetTitle>Not in the directory</SheetTitle>
            <SheetDescription>This person isn't in the directory at this point in time.</SheetDescription>
          </SheetHeader>
        )}
      </SheetContent>
    </Sheet>
  )
}
