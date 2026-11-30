import { createContext, useContext, useState, type ReactNode } from 'react'

/** Which profile the side sheet shows, and as of when (null = now). */
type State = { dn: string | null; seq: number | null }
const Ctx = createContext<{ state: State; open: (dn: string, seq?: number | null) => void; close: () => void } | null>(null)

export function ProfileProvider({ children }: { children: ReactNode }) {
  const [state, set] = useState<State>({ dn: null, seq: null })
  return (
    <Ctx.Provider value={{ state, open: (dn, seq = null) => set({ dn, seq }), close: () => set((s) => ({ ...s, dn: null })) }}>
      {children}
    </Ctx.Provider>
  )
}

export function useProfile() {
  const c = useContext(Ctx)
  if (!c) throw new Error('useProfile outside ProfileProvider')
  return c
}
