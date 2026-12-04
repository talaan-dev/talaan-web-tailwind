import { Search } from 'lucide-react'
import { useEffect, useState } from 'react'
import { first } from '@/api'
import { Avatar } from '@/components/Avatar'
import { Input } from '@/components/ui/input'
import { normDn } from '@/lib/dn'
import { gate } from '@/components/gate'
import { Empty } from '@/components/States'
import { rdnValue } from '@/lib/format'
import { useProfile } from '@/lib/use-profile'
import { usePeople } from '@/lib/queries'

export function PeoplePage() {
  const pq = usePeople()
  const people = pq.data ?? []
  const { open } = useProfile()
  const [q, setQ] = useState('')
  const names = new Map(people.map((p) => [normDn(p.dn), first(p, 'cn')]))
  const shown = people
    .filter((p) => `${first(p, 'cn')} ${first(p, 'uid')} ${first(p, 'title')} ${first(p, 'mail')}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => first(a, 'cn').localeCompare(first(b, 'cn')))
  // M6: say how many match once typing pauses; silent while the filter is empty.
  const [said, setSaid] = useState('')
  const count = shown.length
  useEffect(() => {
    const t = setTimeout(() => setSaid(q === '' ? '' : count === 0 ? 'No one matches' : count === 1 ? '1 person matches' : `${count} people match`), 800)
    return () => clearTimeout(t)
  }, [q, count])
  const blocked = gate('people', pq)
  if (blocked) return blocked
  if (!people.length)
    return (
      <div className="mx-auto w-full max-w-5xl p-4 md:p-6">
        <h1 className="mb-4 text-2xl font-semibold">People</h1>
        <Empty title="No one is in the directory yet.">Add people over LDAP, SCIM or the classic UI, and they show up here.</Empty>
      </div>
    )
  return (
    <div className="mx-auto w-full max-w-5xl p-4 md:p-6">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-2xl font-semibold">People</h1>
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter by name, username, title" aria-label="Filter people" className="pl-8" />
        </div>
      </div>
      <p role="status" className="sr-only">{said}</p>
      <div className="overflow-hidden rounded-lg border bg-card">
        <table className="w-full text-sm">
          <caption className="sr-only">Everyone in the directory</caption>
          <thead className="border-b bg-secondary/50 text-left text-muted-foreground">
            <tr>
              <th scope="col" className="px-4 py-2.5 font-medium">Name</th>
              <th scope="col" className="hidden px-4 py-2.5 font-medium md:table-cell">Title</th>
              <th scope="col" className="hidden px-4 py-2.5 font-medium lg:table-cell">Department</th>
              <th scope="col" className="hidden px-4 py-2.5 font-medium sm:table-cell">Manager</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((p) => (
              <tr key={p.dn} onClick={() => open(p.dn)} className="cursor-pointer border-b last:border-0 hover:bg-accent">
                <td className="px-4 py-2.5">
                  <button type="button" onClick={(e) => (e.stopPropagation(), open(p.dn))} className="flex items-center gap-3 rounded-sm text-left">
                    <Avatar name={first(p, 'cn')} className="size-8" />
                    <span>
                      <span className="block font-medium">{first(p, 'cn')}</span>
                      <span className="block font-mono text-xs text-muted-foreground">{first(p, 'uid')}</span>
                    </span>
                  </button>
                </td>
                <td className="hidden px-4 py-2.5 md:table-cell">{first(p, 'title')}</td>
                <td className="hidden px-4 py-2.5 lg:table-cell">{first(p, 'departmentNumber')}</td>
                <td className="hidden px-4 py-2.5 sm:table-cell">{first(p, 'manager') ? names.get(normDn(first(p, 'manager'))) ?? rdnValue(first(p, 'manager')) : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!shown.length && <p className="p-6 text-center text-muted-foreground">No one matches "{q}". Try part of a name or a username.</p>}
      </div>
    </div>
  )
}
