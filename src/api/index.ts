import { createHttpApi, type Api } from './http'

// `npm run dev` and the e2e build use the mock; a production build talks to Talaan's /ui/api.
// The condition is a build-time constant, so the mock is dropped from production bundles.
export const usingMock = import.meta.env.MODE === 'mock' || (import.meta.env.DEV && import.meta.env.VITE_API !== 'http')
// A dynamic import behind the build-time constant: production builds drop the mock and its demo
// data entirely (a static import left the demo JSON in the bundle).
export const api: Api = usingMock ? (await import('./mock')).mockApi : createHttpApi()
export { safeNext } from './http'
export * from './types'
