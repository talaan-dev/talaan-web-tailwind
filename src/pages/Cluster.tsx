import { CircleCheck, Crown, Server } from 'lucide-react'
import { ApiError, PROBLEM } from '@/api'
import { useCluster } from '@/lib/queries'

export function ClusterPage() {
  const q = useCluster()
  const s = q.data
  const err = q.error instanceof ApiError ? q.error : null

  return (
    <div className="mx-auto w-full max-w-5xl p-4 md:p-6">
      <h1 className="mb-1 text-2xl font-semibold">Cluster</h1>
      <p className="mb-5 text-sm text-muted-foreground">Which servers keep the directory, and which one takes the changes. Refreshes every 10 seconds.</p>
      {err?.type === PROBLEM.notClustered ? (
        <div className="rounded-xl border bg-card p-6">
          <Server className="mb-2 size-6 text-muted-foreground" aria-hidden />
          <p className="font-medium">This server runs on its own.</p>
          <p className="text-sm text-muted-foreground">To add failover, set up a Raft cluster. See "Running a cluster" in the Talaan docs.</p>
        </div>
      ) : q.isError ? (
        <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2.5 text-sm text-destructive">
          Couldn't read the cluster status: {q.error.message}. It will try again in a moment.
        </p>
      ) : !s ? (
        <p className="text-muted-foreground">Loading the cluster status…</p>
      ) : (
        <>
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
          {s.leader == null && (
            <p role="status" className="mb-4 rounded-md bg-tide-soft px-3 py-2 text-sm text-tide">
              No leader right now. Reads still work; changes wait until the members elect one.
            </p>
          )}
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
                        <span className="tabular font-medium">Member {id}</span>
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
