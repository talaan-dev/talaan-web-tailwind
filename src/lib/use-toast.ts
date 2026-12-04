import { createContext, useContext } from 'react'

// Apart from ToastProvider so that file exports only components (fast refresh).
export const Ctx = createContext<(msg: string) => void>(() => {})
export const useToast = () => useContext(Ctx)
