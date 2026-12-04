import type { router as appRouter } from '@/router'

// One title per page (S9), and focus on the new page's heading after a navigation (S1), so a
// keyboard or screen-reader user lands at the top of what changed instead of on <body>.
const TITLES: Record<string, string> = {
  '/login': 'Sign in',
  '/org': 'Org',
  '/people': 'People',
  '/groups': 'Groups',
  '/history': 'History',
  '/cluster': 'Cluster',
  '/me': 'Me',
  '/me/password': 'Change password',
}

export const titleFor = (pathname: string) => {
  const path = pathname.replace(/^\/ui(?=\/|$)/, '') || '/'
  return `${TITLES[path] ?? 'Not found'} · Talaan`
}

/** The new page's h1 once it renders, else <main>. Lazy pages and loading states are late, and
 *  until then the old page's h1 is still in the DOM: wait for a different, connected one. */
function focusHeading(old: Element | null, deadline = performance.now() + 3000) {
  const h1 = document.querySelector<HTMLElement>('main h1')
  if (h1 && h1 !== old) {
    if (!h1.hasAttribute('tabindex')) h1.tabIndex = -1
    h1.focus({ preventScroll: false })
    return
  }
  if (performance.now() < deadline) requestAnimationFrame(() => focusHeading(old, deadline))
  else document.querySelector<HTMLElement>('main')?.focus()
}

export function watchRoutes(r: typeof appRouter) {
  let firstLoad = true
  let leaving: Element | null = null // the heading of the page we're navigating away from
  document.title = titleFor(r.state.location.pathname)
  r.subscribe('onBeforeNavigate', () => {
    leaving = document.querySelector('main h1')
  })
  r.subscribe('onResolved', ({ toLocation, pathChanged }) => {
    document.title = titleFor(toLocation.pathname)
    // Only on a real page change: scrubbing rewrites ?asOf= and must keep focus on the slider.
    // Not on the very first page load (the browser starts at the top already); a sign-in is a
    // navigation, so it does move focus.
    if (firstLoad) {
      firstLoad = false
      return
    }
    if (pathChanged) focusHeading(leaving)
  })
}
