import { createHttpApi, type Api } from './http'
import { mockApi } from './mock'

// `npm run dev` and the e2e build use the mock; a production build talks to Talaan's /ui/api.
// The condition is a build-time constant, so the mock is dropped from production bundles.
export const usingMock = import.meta.env.MODE === 'mock' || (import.meta.env.DEV && import.meta.env.VITE_API !== 'http')
export const api: Api = usingMock ? mockApi : createHttpApi()
export { safeNext } from './http'
export * from './types'
