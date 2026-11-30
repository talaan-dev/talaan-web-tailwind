import { RotateCcw } from 'lucide-react'
import type { ReactNode } from 'react'
import { ApiError } from '@/api'
import { Button } from '@/components/ui/button'

/** One way to say "still loading", "that failed" and "nothing here" on every screen. */
export function Loading({ what }: { what: string }) {
  return (
    <p role="status" className="p-6 text-muted-foreground">
      Loading {what}…
    </p>
  )
}

export function Failed({ what, error, retry }: { what: string; error: unknown; retry: () => void }) {
  const detail = error instanceof ApiError ? error.detail : 'The server could not be reached.'
  return (
    <div role="alert" className="m-4 rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-sm md:m-6">
      <p className="font-medium text-destructive">Couldn't load {what}.</p>
      <p className="mt-1 text-foreground">{detail}</p>
      <Button variant="outline" size="sm" className="mt-3" onClick={retry}>
        <RotateCcw aria-hidden /> Try again
      </Button>
    </div>
  )
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed bg-card p-8 text-center">
      <p className="font-medium">{title}</p>
      {children && <p className="mt-1 text-sm text-muted-foreground">{children}</p>}
    </div>
  )
}

type Q = { isPending: boolean; isError: boolean; error: unknown; refetch: () => unknown }
/** Loading or error UI for the first query that needs it, or null when they all have data. */
export function gate(what: string, ...qs: Q[]) {
  const failed = qs.find((q) => q.isError)
  if (failed) return <Failed what={what} error={failed.error} retry={() => qs.forEach((q) => q.isError && q.refetch())} />
  if (qs.some((q) => q.isPending)) return <Loading what={what} />
  return null
}
