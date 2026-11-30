import { first, type DirEvent, type Entry } from '@/api'
import { normDn } from './dn'
import { rdnValue } from './format'

export function namesOf(events: DirEvent[]) {
  const m = new Map<string, string>()
  for (const e of events) if (e.entry) m.set(normDn(e.dn), first(e.entry, 'cn'))
  return m
}

function before(e: DirEvent, all: DirEvent[]): Entry | null {
  let prev: Entry | null = null
  for (const x of all) if (x.dn === e.dn && x.seq < e.seq && (!prev || x.seq > 0)) prev = x.entry ?? prev
  return prev
}

/** One plain sentence per change: "Carla Ramos now reports to Paolo Garcia". */
export function describe(e: DirEvent, all: DirEvent[], names: Map<string, string>): string {
  const name = (dn: string) => names.get(normDn(dn)) ?? rdnValue(dn)
  switch (e.kind) {
    case 'added': {
      const t = first(e.entry ?? undefined, 'title')
      return t ? `${name(e.dn)} joined as ${t}` : `${name(e.dn)} was added`
    }
    case 'deleted':
      return `${name(e.dn)} left`
    case 'renamed':
      return `${name(e.dn)} was renamed`
    case 'modified': {
      const a = before(e, all)?.attributes ?? {}
      const b = e.entry?.attributes ?? {}
      const parts = [...new Set([...Object.keys(a), ...Object.keys(b)])]
        .filter((k) => JSON.stringify(a[k] ?? []) !== JSON.stringify(b[k] ?? []))
        .map((k) =>
          k === 'manager' ? `now reports to ${name(b[k]?.[0] ?? '')}` : k === 'title' ? `title is now ${b[k]?.[0]}` : `${k} changed`,
        )
      return `${name(e.dn)}: ${parts.join(', ') || 'no visible change'}`
    }
  }
}
