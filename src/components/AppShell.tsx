import { Link, Outlet, useLocation, useNavigate } from '@tanstack/react-router'
import { Boxes, History, KeyRound, LogOut, Monitor, Moon, Network, Search, Server, Sun, User, Users } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { api, ApiError, first, type Section } from '@/api'
import { useToast } from '@/lib/use-toast'
import { Avatar } from '@/components/Avatar'
import { ProfileSheet } from '@/components/ProfileSheet'
import { Button } from '@/components/ui/button'
import { Command, CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command'
import { useProfile } from '@/lib/use-profile'
import { useMe, usePeople } from '@/lib/queries'
import { useTheme } from '@/lib/theme'

// M4: the nav sits before the content on wide screens (sidebar) and after it on phones (bottom
// bar), in the DOM and not only visually, so tab and reading order follow what's on screen.
const WIDE = '(min-width: 48rem)' // Tailwind's md
const useWide = () =>
  useSyncExternalStore(
    (cb) => {
      const mq = matchMedia(WIDE)
      mq.addEventListener('change', cb)
      return () => mq.removeEventListener('change', cb)
    },
    () => matchMedia(WIDE).matches,
  )

const NAV: { section: Section; to: string; label: string; icon: typeof Users }[] = [
  { section: 'people', to: '/people', label: 'People', icon: Users },
  { section: 'groups', to: '/groups', label: 'Groups', icon: Boxes },
  { section: 'org', to: '/org', label: 'Org', icon: Network },
  { section: 'history', to: '/history', label: 'History', icon: History },
  { section: 'cluster', to: '/cluster', label: 'Cluster', icon: Server },
  { section: 'me', to: '/me', label: 'Me', icon: User },
]

// m3: show the shortcut the way this platform writes it (the handler accepts both).
const MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)
// m4: the theme button says what pressing it does (same order as useTheme's cycle).
const NEXT_THEME = { system: 'light', light: 'dark', dark: 'system' } as const

export function AppShell() {
  const me = useMe().data
  const people = usePeople().data ?? []
  const { open } = useProfile()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  // An admin reset with "must change": nothing else works until the new password is chosen.
  const mustChange = me?.must_change_password === true
  useEffect(() => {
    if (mustChange && pathname !== '/me/password') navigate({ to: '/me/password', replace: true })
  }, [mustChange, pathname, navigate])
  const { pref, cycle } = useTheme()
  const [palette, setPalette] = useState(false)
  const queries = useQueryClient()
  const toast = useToast()
  const signOut = async () => {
    // The cookie is stateless on the server: this ends the session in this browser only.
    try {
      await api.logout()
    } catch (e) {
      // Still signed in: say so instead of pretending.
      toast(`Couldn't sign out: ${e instanceof ApiError ? e.detail : 'the server could not be reached'}. Try again.`)
      return
    }
    queries.clear()
    navigate({ to: '/login' })
  }
  // Cluster is the configured admin's only: gate it on configured_admin too, never on admin (Carl).
  const nav = NAV.filter((n) => me?.can.sections.includes(n.section) && (n.section !== 'cluster' || me.can.configured_admin))
  const ThemeIcon = pref === 'dark' ? Moon : pref === 'light' ? Sun : Monitor

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'k' || !(e.metaKey || e.ctrlKey)) return
      e.preventDefault()
      setPalette((p) => !p)
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [])

  const run = (f: () => void) => () => (setPalette(false), f())
  const wide = useWide()
  // Crossing the breakpoint remounts the nav, which drops focus to <body> if it was in there (Carl).
  // The media query's change event fires before React re-renders, so note the focused link then,
  // and refocus its twin in the new nav (or main) once it's in the DOM.
  const navRef = useRef<HTMLElement>(null)
  const refocus = useRef<string | null>(null)
  useEffect(() => {
    const mq = matchMedia(WIDE)
    const note = () => {
      const a = document.activeElement
      refocus.current = a && navRef.current?.contains(a) ? (a.getAttribute('href') ?? '') : null
    }
    mq.addEventListener('change', note)
    return () => mq.removeEventListener('change', note)
  }, [])
  useLayoutEffect(() => {
    const href = refocus.current
    refocus.current = null
    if (href === null) return
    const twin = href ? navRef.current?.querySelector<HTMLElement>(`a[href="${CSS.escape(href)}"]`) : null
    ;(twin ?? document.getElementById('main'))?.focus()
  }, [wide])
  const navBar = (
    <nav ref={navRef} aria-label="Main" className="flex shrink-0 border-t bg-card md:w-56 md:flex-col md:border-t-0 md:border-r">
      <div className="hidden items-center gap-2 px-5 py-5 md:flex">
        <span aria-hidden className="grid size-8 place-items-center rounded-md bg-primary font-heading font-bold text-primary-foreground">t</span>
        <span className="font-heading text-lg font-semibold">Talaan</span>
      </div>
      <ul className="flex flex-1 justify-around md:flex-col md:justify-start md:gap-0.5 md:px-3">
        {nav.map(({ to, label, icon: Icon }) => (
          <li key={to}>
            <Link
              to={to}
              className="flex flex-col items-center gap-0.5 rounded-md px-2 py-2 text-[0.7rem] sm:px-3 sm:text-xs text-muted-foreground hover:bg-accent hover:text-foreground md:flex-row md:gap-3 md:text-sm"
              activeProps={{ className: 'bg-narra-soft !text-primary font-medium', 'aria-current': 'page' }}
            >
              <Icon className="size-5 md:size-4" aria-hidden />
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )

  return (
    <div className="flex h-dvh flex-col md:flex-row">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-card focus:px-3 focus:py-2">
        Skip to content
      </a>
      {wide && navBar}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <header className="flex items-center gap-2 border-b bg-card px-4 py-2.5 md:px-6">
          <button
            type="button"
            onClick={() => setPalette(true)}
            aria-keyshortcuts={MAC ? 'Meta+K' : 'Control+K'}
            className="flex h-9 flex-1 items-center gap-2 rounded-md border bg-background px-3 text-sm text-muted-foreground hover:border-input md:max-w-md"
          >
            <Search className="size-4" aria-hidden />
            <span className="flex-1 text-left">Search people and actions</span>
            <kbd aria-hidden className="hidden rounded border bg-card px-1.5 font-mono text-xs sm:inline">{MAC ? '⌘ K' : 'Ctrl K'}</kbd>
          </button>
          <div className="ml-auto flex items-center gap-2">
            <Button variant="ghost" size="icon" onClick={cycle} aria-label={`Theme: ${pref}. Switch to ${NEXT_THEME[pref]}`}>
              <ThemeIcon aria-hidden />
            </Button>
            <Button variant="ghost" size="icon" onClick={signOut} aria-label="Sign out">
              <LogOut aria-hidden />
            </Button>
            {me && (
              <Link to="/me" className="flex items-center gap-2 rounded-md p-1 hover:bg-accent" aria-label={`Signed in as ${first(me, 'cn')}`}>
                <Avatar name={first(me, 'cn')} className="size-8" />
                <span className="hidden text-sm font-medium lg:inline">{first(me, 'cn')}</span>
              </Link>
            )}
          </div>
        </header>
        <main id="main" tabIndex={-1} className="flex min-h-0 flex-1 flex-col overflow-y-auto outline-none">
          <Outlet />
        </main>
      </div>
      {!wide && navBar}
      <CommandDialog open={palette} onOpenChange={setPalette} title="Search" description="Find a person or run an action">
        <Command>
        <CommandInput placeholder="Type a name, username or action…" />
        <CommandList>
          <CommandEmpty>No one or nothing matches that.</CommandEmpty>
          <CommandGroup heading="People">
            {people.map((p) => (
              <CommandItem key={p.dn} value={`${first(p, 'cn')} ${first(p, 'uid')} ${first(p, 'title')}`} onSelect={run(() => open(p.dn))}>
                <Avatar name={first(p, 'cn')} className="size-6 text-[0.65rem]" />
                <span>{first(p, 'cn')}</span>
                <span className="ml-auto truncate text-xs text-muted-foreground">{first(p, 'title')}</span>
              </CommandItem>
            ))}
          </CommandGroup>
          <CommandGroup heading="Actions">
            {nav.map(({ to, label, icon: Icon }) => (
              <CommandItem key={to} onSelect={run(() => navigate({ to }))}><Icon aria-hidden /> Go to {label}</CommandItem>
            ))}
            <CommandItem onSelect={run(() => navigate({ to: '/me/password' }))}><KeyRound aria-hidden /> Change password</CommandItem>
            <CommandItem onSelect={run(cycle)}><ThemeIcon aria-hidden /> Change theme</CommandItem>
            <CommandItem onSelect={run(signOut)}><LogOut aria-hidden /> Sign out</CommandItem>
          </CommandGroup>
        </CommandList>
        </Command>
      </CommandDialog>
      <ProfileSheet />
    </div>
  )
}
