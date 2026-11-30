import { createRootRoute, createRoute, createRouter, Link, Outlet, redirect, useNavigate } from '@tanstack/react-router'
import { z } from 'zod'
import { AppShell } from '@/components/AppShell'
import { ClusterPage } from '@/pages/Cluster'
import { GroupsPage } from '@/pages/Groups'
import { HistoryPage } from '@/pages/History'
import { LoginPage } from '@/pages/Login'
import { MePage } from '@/pages/Me'
import { OrgPage } from '@/pages/Org'
import { PasswordPage } from '@/pages/Password'
import { PeoplePage } from '@/pages/People'

const root = createRootRoute({
  component: Outlet,
  notFoundComponent: () => (
    <div className="p-6">
      <h1 className="text-2xl font-semibold">Nothing here</h1>
      <p className="mt-1 text-muted-foreground">This page doesn't exist. <Link to="/org" className="text-primary underline">Go to the org</Link>.</p>
    </div>
  ),
})
// The login page sits outside the shell: the shell asks for /me, which would bounce back to login.
const shell = createRoute({ getParentRoute: () => root, id: 'app', component: AppShell })
const page = (path: string, component: () => React.ReactNode) => createRoute({ getParentRoute: () => shell, path, component })

const org = createRoute({
  getParentRoute: () => shell,
  path: '/org',
  validateSearch: z.object({ asOf: z.number().int().positive().optional() }),
  component: function OrgRoute() {
    const { asOf } = org.useSearch()
    const navigate = useNavigate({ from: '/org' })
    return <OrgPage asOf={asOf ?? null} setAsOf={(s) => navigate({ search: s == null ? {} : { asOf: s }, replace: true })} />
  },
})

const routeTree = root.addChildren([
  createRoute({ getParentRoute: () => root, path: '/login', component: LoginPage }),
  shell.addChildren([
  createRoute({ getParentRoute: () => shell, path: '/', beforeLoad: () => { throw redirect({ to: '/org' }) } }),
  org,
  page('/people', PeoplePage),
  page('/groups', GroupsPage),
  page('/history', HistoryPage),
  page('/cluster', ClusterPage),
  page('/me', MePage),
  page('/me/password', PasswordPage),
  ]),
])

export const router = createRouter({ routeTree, basepath: '/ui' })

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}
