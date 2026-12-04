import { Failed, Loading } from '@/components/States'

// Apart from States.tsx so that file exports only components (fast refresh).
type Q = { isPending: boolean; isError: boolean; error: unknown; refetch: () => unknown }
/** Loading or error UI for the first query that needs it, or null when they all have data. */
export function gate(what: string, ...qs: Q[]) {
  const failed = qs.find((q) => q.isError)
  if (failed) return <Failed what={what} error={failed.error} retry={() => qs.forEach((q) => q.isError && q.refetch())} />
  if (qs.some((q) => q.isPending)) return <Loading what={what} />
  return null
}
