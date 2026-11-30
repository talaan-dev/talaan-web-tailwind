const dt = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' })
const d = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })

export const when = (ms: number) => dt.format(ms)
export const day = (ms: number) => d.format(ms)
export const initials = (name: string) =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('')
/** "uid=juan,ou=people,…" → "juan". */
export const rdnValue = (dn: string) => dn.split(',')[0]?.split('=')[1] ?? dn
