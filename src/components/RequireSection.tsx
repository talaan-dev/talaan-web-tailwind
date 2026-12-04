import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import type { Section } from '@/api'
import { gate } from '@/components/gate'
import { Empty } from '@/components/States'
import { useMe } from '@/lib/queries'

const LABEL: Record<Section, string> = { people: 'People', groups: 'Groups', org: 'Org', history: 'History', cluster: 'Cluster', me: 'Me' }

/** A page outside your /me sections (or Cluster without configured_admin) shows "not available"
 *  before it asks the server for anything: no data, no 403s. The server still checks every call. */
export function RequireSection({ section, children }: { section: Section; children: ReactNode }) {
  const mq = useMe()
  const blocked = gate('your access', mq)
  if (blocked || !mq.data) return blocked
  const { can } = mq.data
  const allowed = can.sections.includes(section) && (section !== 'cluster' || can.configured_admin)
  if (allowed) return children
  return (
    <div className="mx-auto w-full max-w-3xl p-4 md:p-6">
      <h1 className="mb-4 text-2xl font-semibold">{LABEL[section]}</h1>
      <Empty title="This page isn't available to you.">
        Your account can't open {LABEL[section]}. Ask an administrator if you need it.{' '}
        <Link to="/org" className="font-medium text-primary underline-offset-4 hover:underline">
          Go to the org chart
        </Link>
      </Empty>
    </div>
  )
}
