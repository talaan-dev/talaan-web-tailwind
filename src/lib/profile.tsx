import { useState, type ReactNode } from 'react'
import { Ctx, type State } from './use-profile'

export function ProfileProvider({ children }: { children: ReactNode }) {
  const [state, set] = useState<State>({ dn: null, seq: null })
  return (
    <Ctx.Provider value={{ state, open: (dn, seq = null) => set({ dn, seq }), close: () => set((s) => ({ ...s, dn: null })) }}>
      {children}
    </Ctx.Provider>
  )
}
