import { useState } from 'react'
import { first } from '@/api'
import { memberDns, normDn } from '@/lib/dn'
import { Avatar } from '@/components/Avatar'
import { gate } from '@/components/gate'
import { Empty } from '@/components/States'
import { useProfile } from '@/lib/use-profile'
import { useGroups, usePeople } from '@/lib/queries'
import { cn } from '@/lib/utils'

export function GroupsPage() {
  const gq = useGroups()
  const pq = usePeople()
  const groups = [...(gq.data ?? [])].sort((a, b) => first(a, 'cn').localeCompare(first(b, 'cn')))
  const people = pq.data ?? []
  const { open } = useProfile()
  const [picked, setPicked] = useState<string | null>(null)
  const group = groups.find((g) => g.dn === picked) ?? groups[0]
  const byDn = new Map(people.map((p) => [normDn(p.dn), p]))
  const name = (dn: string) => first(byDn.get(dn), 'cn') || dn
  const members = (group ? memberDns(group, people) : []).sort((a, b) => name(a).localeCompare(name(b)))

  const blocked = gate('groups', gq, pq)
  if (blocked) return blocked
  return (
    <div className="mx-auto w-full max-w-5xl p-4 md:p-6">
      <h1 className="mb-1 text-2xl font-semibold">Groups</h1>
      <p className="mb-5 text-sm text-muted-foreground">Who belongs to which group. Pick a group to see its members.</p>
      {!groups.length ? (
        <Empty title="No groups yet.">Groups appear here once someone is added to one.</Empty>
      ) : (
        <div className="grid gap-4 md:grid-cols-[18rem_1fr]">
          <ul aria-label="Groups" className="space-y-1.5">
            {groups.map((g) => {
              const active = g.dn === group?.dn
              return (
                <li key={g.dn}>
                  <button
                    type="button"
                    aria-pressed={active}
                    onClick={() => setPicked(g.dn)}
                    className={cn(
                      'w-full rounded-lg border bg-card px-4 py-3 text-left hover:border-primary/50',
                      active && 'border-primary bg-narra-soft',
                    )}
                  >
                    <span className="flex items-baseline justify-between gap-2">
                      <span className="font-medium">{first(g, 'cn')}</span>
                      <span className="tabular text-sm text-muted-foreground">{memberDns(g, people).length}</span>
                    </span>
                    <span className="block text-sm text-muted-foreground">{first(g, 'description')}</span>
                  </button>
                </li>
              )
            })}
          </ul>
          {group && (
            <section aria-labelledby="members-h" className="h-fit rounded-xl border bg-card p-5">
              <h2 id="members-h" className="font-heading text-xl font-semibold">{first(group, 'cn')}</h2>
              <p className="mb-4 text-sm text-muted-foreground">
                <span className="tabular">{members.length}</span> {members.length === 1 ? 'member' : 'members'} · {first(group, 'description')}
              </p>
              <ul className="grid gap-1 sm:grid-cols-2">
                {members.map((dn) => {
                  const p = byDn.get(dn)
                  return (
                    <li key={dn}>
                      <button type="button" onClick={() => open(p?.dn ?? dn)} className="flex w-full items-center gap-3 rounded-md p-2 text-left hover:bg-accent">
                        <Avatar name={name(dn)} className="size-8" />
                        <span className="min-w-0">
                          <span className="block font-medium">{name(dn)}</span>
                          <span className="block text-xs text-muted-foreground">{first(p, 'title')}</span>
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            </section>
          )}
        </div>
      )}
    </div>
  )
}
