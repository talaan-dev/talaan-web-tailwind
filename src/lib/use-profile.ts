import { createContext, useContext } from 'react'

// Apart from ProfileProvider so that file exports only components (fast refresh).

/** Which profile the side sheet shows, and as of when (null = now). */
export type State = { dn: string | null; seq: number | null }

export const Ctx = createContext<{ state: State; open: (dn: string, seq?: number | null) => void; close: () => void } | null>(null)

export function useProfile() {
  const c = useContext(Ctx)
  if (!c) throw new Error('useProfile outside ProfileProvider')
  return c
}
