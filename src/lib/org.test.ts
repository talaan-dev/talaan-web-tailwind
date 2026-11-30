import { describe, expect, it } from 'vitest'
import { buildForest, layout, NODE_W } from './org'
import { LOG, stateAt, dnOf } from '@/api/mock'
import type { Entry } from '@/api'

const e = (uid: string, manager?: string): Entry => ({
  dn: dnOf(uid),
  attributes: { cn: [uid], ...(manager ? { manager: [dnOf(manager)] } : {}) },
})

describe('org', () => {
  it('builds the tree from manager and centres managers over reports', () => {
    const { nodes } = layout(buildForest([e('boss'), e('a', 'boss'), e('b', 'boss')]), new Set())
    const [boss, a, b] = ['boss', 'a', 'b'].map((u) => nodes.find((n) => n.dn === dnOf(u))!)
    expect(boss.reports).toBe(2)
    expect(a.parent).toBe(boss.dn)
    expect(boss.x + NODE_W / 2).toBe((a.x + b.x + NODE_W) / 2)
  })

  it('survives a manager cycle', () => {
    const { nodes } = layout(buildForest([e('x', 'y'), e('y', 'x')]), new Set())
    expect(nodes).toHaveLength(2)
  })

  it('collapsed managers hide their reports', () => {
    const roots = buildForest([e('boss'), e('a', 'boss')])
    expect(layout(roots, new Set([dnOf('boss')])).nodes).toHaveLength(1)
  })

  it('time travel: carla reported to liza before 2025-03-10, then to paolo', () => {
    const carlaAt = (seq: number) => stateAt(seq).find((x) => x.dn === dnOf('carla'))!.attributes.manager[0]
    const move = LOG.find((x) => x.dn === dnOf('carla') && x.kind === 'modified')!.seq
    expect(carlaAt(move - 1)).toBe(dnOf('liza'))
    expect(carlaAt(move)).toBe(dnOf('paolo'))
    expect(stateAt(LOG.length).some((x) => x.dn === dnOf('rose'))).toBe(false)
  })
})
