import { Link } from '@tanstack/react-router'
import { KeyRound } from 'lucide-react'
import { first } from '@/api'
import { Avatar } from '@/components/Avatar'
import { PersonDetails } from '@/components/ProfileSheet'
import { Button } from '@/components/ui/button'
import { sameDn } from '@/lib/dn'
import { gate } from '@/components/gate'
import { Empty } from '@/components/States'
import { useProfile } from '@/lib/use-profile'
import { useMe, usePeople } from '@/lib/queries'

export function MePage() {
  const mq = useMe()
  const pq = usePeople()
  const me = mq.data
  const people = pq.data ?? []
  const { open } = useProfile()
  const entry = people.find((p) => sameDn(p.dn, me?.dn))
  const blocked = gate('your profile', mq, pq)
  if (blocked || !me) return blocked
  if (!entry)
    return (
      <div className="p-4 md:p-6">
        <Empty title="Your account has no profile entry.">You can still change your password. Ask an admin if this looks wrong.</Empty>
      </div>
    )
  const manager = first(entry, 'manager')
  const team = manager ? people.filter((p) => sameDn(first(p, 'manager'), manager) && !sameDn(p.dn, me.dn)) : []
  return (
    <div className="mx-auto w-full max-w-3xl p-4 md:p-6">
      <div className="mb-6 flex flex-wrap items-center gap-4">
        <Avatar name={first(entry, 'cn')} className="size-16 text-xl" />
        <div className="flex-1">
          <h1 className="text-2xl font-semibold">{first(entry, 'cn')}</h1>
          <p className="text-muted-foreground">{first(entry, 'title')}</p>
        </div>
        <Button asChild>
          <Link to="/me/password"><KeyRound aria-hidden /> Change password</Link>
        </Button>
      </div>
      <div className="grid gap-6 lg:grid-cols-[1fr_16rem]">
        <div className="rounded-xl border bg-card p-5">
          <PersonDetails entry={entry} people={people} seq={null} onOpen={(dn) => open(dn)} />
        </div>
        <section aria-labelledby="team-h" className="h-fit rounded-xl border bg-card p-5">
          <h2 id="team-h" className="mb-3 text-base font-semibold">My team</h2>
          {team.length ? (
            <ul className="space-y-2">
              {team.map((p) => (
                <li key={p.dn}>
                  <button type="button" onClick={() => open(p.dn)} className="flex w-full items-center gap-2 rounded-md p-1 text-left text-sm hover:bg-accent">
                    <Avatar name={first(p, 'cn')} className="size-7 text-xs" /> {first(p, 'cn')}
                  </button>
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-muted-foreground">No teammates share your manager.</p>}
        </section>
      </div>
    </div>
  )
}
