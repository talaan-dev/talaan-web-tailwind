import { first, type Entry } from '@/api'
import { normDn } from './dn'

export const NODE_W = 240
export const NODE_H = 88 // room for a name and a title on two lines each
const GAP_X = 20
const GAP_Y = 72
const ROOT_GAP = 56

type TreeNode = { entry: Entry; children: TreeNode[] }

export type Placed = {
  dn: string
  entry: Entry
  x: number
  y: number
  level: number // 1-based, for aria-level
  parent?: string
  posinset: number
  setsize: number
  reports: number // direct reports, shown or not
  expanded: boolean
}

const byName = (a: TreeNode, b: TreeNode) => first(a.entry, 'cn').localeCompare(first(b.entry, 'cn'))

/** Manager → reports forest. Roots: no manager in the set. Cycles can't hang it: anyone not reached becomes a root. */
export function buildForest(entries: Entry[]): TreeNode[] {
  const nodes = new Map(entries.map((e) => [normDn(e.dn), { entry: e, children: [] as TreeNode[] }]))
  const roots: TreeNode[] = []
  for (const n of nodes.values()) {
    const parent = nodes.get(normDn(first(n.entry, 'manager')))
    if (parent && parent !== n) parent.children.push(n)
    else roots.push(n)
  }
  const seen = new Set<TreeNode>()
  const walk = (n: TreeNode) => {
    if (seen.has(n)) return
    seen.add(n)
    n.children.forEach(walk)
  }
  roots.forEach(walk)
  for (const n of nodes.values())
    if (!seen.has(n)) {
      roots.push(n)
      walk(n)
    }
  for (const n of nodes.values()) n.children.sort(byName)
  return roots.sort(byName)
}

/** Simple tidy layout: leaves side by side, each manager centred over its visible reports. */
export function layout(roots: TreeNode[], collapsed: Set<string>) {
  const out: Placed[] = []
  const seen = new Set<TreeNode>()
  const place = (n: TreeNode, level: number, left: number, parent: string | undefined, pos: number, size: number): number => {
    seen.add(n)
    const kids = n.children.filter((c) => !seen.has(c))
    const expanded = kids.length > 0 && !collapsed.has(n.entry.dn)
    const me: Placed = {
      dn: n.entry.dn, entry: n.entry, x: left, y: (level - 1) * (NODE_H + GAP_Y), level, parent,
      posinset: pos, setsize: size, reports: kids.length, expanded,
    }
    out.push(me)
    if (!expanded) return NODE_W
    let cursor = left
    kids.forEach((c, i) => (cursor += place(c, level + 1, cursor, n.entry.dn, i + 1, kids.length) + GAP_X))
    const span = cursor - GAP_X - left
    me.x = left + span / 2 - NODE_W / 2
    return Math.max(span, NODE_W)
  }
  let cursor = 0
  roots.forEach((r, i) => (cursor += place(r, 1, cursor, undefined, i + 1, roots.length) + ROOT_GAP))
  const width = Math.max(0, cursor - ROOT_GAP)
  const height = out.reduce((h, p) => Math.max(h, p.y + NODE_H), 0)
  return { nodes: out, width, height }
}
