import '@fontsource-variable/schibsted-grotesk'
import '@fontsource-variable/atkinson-hyperlegible-next'
import './index.css'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider } from '@tanstack/react-router'
import { setNonce } from 'get-nonce'
import { LazyMotion, MotionConfig } from 'motion/react'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { applyTheme, readPref } from '@/lib/theme'
import { ProfileProvider } from '@/lib/profile'
import { ToastProvider } from '@/lib/toast'
import { watchRoutes } from '@/lib/routeA11y'
import { router } from '@/router'

// Talaan swaps __CSP_NONCE__ per response; Radix's scroll lock tags its <style> with it.
const nonce = document.querySelector<HTMLMetaElement>('meta[name="csp-nonce"]')?.content
if (nonce && nonce !== '__CSP_NONCE__') setNonce(nonce)
applyTheme(readPref()) // before first paint, without an inline script

import { ApiError } from '@/api'
// Queries (GETs) retry once on network or 5xx errors; a 4xx won't change by asking again. Mutations never retry.
watchRoutes(router)

const loadMotionFeatures = () => import('@/lib/motion-features').then((r) => r.default)

const queries = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, retry: (n, err) => n < 1 && !(err instanceof ApiError && err.status < 500) },
    mutations: { retry: false },
  },
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queries}>
      <MotionConfig reducedMotion="user">
        {/* strict: a full `motion.*` component anywhere would throw, so the bundle stays small. */}
        <LazyMotion features={loadMotionFeatures} strict>
          <ToastProvider>
            <ProfileProvider>
              <RouterProvider router={router} />
            </ProfileProvider>
          </ToastProvider>
        </LazyMotion>
      </MotionConfig>
    </QueryClientProvider>
  </StrictMode>,
)
