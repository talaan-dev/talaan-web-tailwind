import { CircleCheck, Crown, Pause, Play, Server } from 'lucide-react'
import { useState } from 'react'
import { ApiError, PROBLEM } from '@/api'
import { Failed, Loading } from '@/components/States'
import { Button } from '@/components/ui/button'
import { useCluster } from '@/lib/queries'

export function ClusterPage() {
  const [paused, setPaused] = useState(false) // M7: auto-updating content can be paused (WCAG 2.2.2)
  const q = useCluster(paused)
  const s = q.data
  const err = q.error instanceof ApiError ? q.error : null
  const stale = `Couldn't refresh. This is the status from ${new Date(q.dataUpdatedAt).toLocaleTimeString()}.`
  const leaderless = s != null && s.leader == null
  const noLeader = 'No leader right now. Reads still work; changes wait until the members elect one.'

  return (
    <div className="mx-auto w-full max-w-5xl p-4 md:p-6">
      <h1 className="mb-1 text-2xl font-semibold">Cluster</h1>
      {/* Always mounted: live regions inserted already filled are often missed (Carl). */}
      <p role="status" className="sr-only">{q.isError && s ? stale : ''}</p>
      {/* Leader status: always mounted, text swapped in (see the note above). */}
      <p role="status" className="sr-only">{leaderless ? noLeader : ''}</p>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          Which servers keep the directory, and which one takes the changes.{' '}
          {paused ? 'Updates are paused.' : 'Refreshes every 10 seconds.'}
        </p>
        <Button variant="outline" size="sm" onClick={() => setPaused((p) => !p)}>
          {paused ? <Play aria-hidden /> : <Pause aria-hidden />} {paused ? 'Resume updates' : 'Pause updates'}
        </Button>
      </div>
      {err?.type === PROBLEM.notClustered ? (
        <div className="rounded-xl border bg-card p-6">
          <Server className="mb-2 size-6 text-muted-foreground" aria-hidden />
          <p className="font-medium">This server runs on its own.</p>
          <p className="text-sm text-muted-foreground">To add failover, set up a Raft cluster. See "Running a cluster" in the Talaan docs.</p>
        </div>
      ) : q.isError && !s ? (
        <Failed what="the cluster status" error={q.error} retry={() => q.refetch()} />
      ) : !s ? (
        <Loading what="the cluster status" />
      ) : (
        <>
          {q.isError && (
            // M7: a failed refresh keeps the last status on screen instead of replacing it.
            <div className="mb-4 flex flex-wrap items-center gap-2 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm">
              <span>{stale}</span>
              <Button variant="outline" size="sm" onClick={() => q.refetch()}>Try again</Button>
            </div>
          )}
          <dl className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
            {[
              ['Leader', s.leader != null ? `Member ${s.leader}` : 'None (electing)'],
              ['Term', String(s.term)],
              ['Changes applied here', s.last_applied != null ? String(s.last_applied) : '—'],
              ['Voting members', `${s.voters.length} of ${Object.keys(s.members).length}`],
            ].map(([k, v]) => (
              <div key={k} className="rounded-lg border bg-card p-4">
                <dt className="text-sm text-muted-foreground">{k}</dt>
                <dd className="tabular font-heading text-xl font-semibold">{v}</dd>
              </div>
            ))}
          </dl>
          {/* Visible only, no role: the sr-only status above announces it, so it is not said twice. */}
          {leaderless && <p className="mb-4 rounded-md bg-tide-soft px-3 py-2 text-sm text-tide">{noLeader}</p>}
          <div className="overflow-x-auto rounded-lg border bg-card">
            <table className="w-full text-sm">
              <caption className="sr-only">Cluster members</caption>
              <thead className="border-b bg-secondary/50 text-left text-muted-foreground">
                <tr>
                  <th scope="col" className="px-4 py-2.5 font-medium">Member</th>
                  <th scope="col" className="px-4 py-2.5 font-medium">Role</th>
                  <th scope="col" className="hidden px-4 py-2.5 font-medium md:table-cell">LDAP</th>
                  <th scope="col" className="hidden px-4 py-2.5 font-medium lg:table-cell">API</th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(s.members).map(([id, m]) => {
                  const n = Number(id)
                  const role = n === s.leader ? 'Leader' : s.voters.includes(n) ? 'Voter' : 'Learner (doesn\'t vote yet)'
                  return (
                    <tr key={id} className="border-b last:border-0">
                      <td className="px-4 py-2.5">
                        <span className="tabular font-medium">Member {id}</span>{' '}
                        {n === s.id && <span className="ml-2 text-xs text-muted-foreground">(answered this page)</span>}
                      </td>
                      <td className="px-4 py-2.5">
                        <span className="inline-flex items-center gap-1.5">
                          {n === s.leader ? <Crown className="size-4 text-primary" aria-hidden /> : <CircleCheck className="size-4 text-muted-foreground" aria-hidden />}
                          {role}
                        </span>
                      </td>
                      <td className="hidden px-4 py-2.5 font-mono text-xs md:table-cell">{m.ldap_url}</td>
                      <td className="hidden px-4 py-2.5 font-mono text-xs lg:table-cell">{m.api_url}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            This is member {s.id}'s view of the cluster. Talaan doesn't report each member's health here yet.
          </p>
        </>
      )}
    </div>
  )
}
