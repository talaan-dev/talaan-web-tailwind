import { AnimatePresence, m, useReducedMotion } from 'motion/react'
import { ChevronDown, ChevronRight, Maximize, Minus, Plus } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { first, type Entry } from '@/api'
import { Avatar } from '@/components/Avatar'
import { Button } from '@/components/ui/button'
import { buildForest, layout, NODE_H, NODE_W, type Placed } from '@/lib/org'
import { cn } from '@/lib/utils'

type View = { x: number; y: number; k: number }
const PAD = 32

export function OrgCanvas({
  entries, current, past, onOpen,
}: {
  entries: Entry[]
  current: Set<string> // who exists now, to mark people who have since left
  past: boolean
  onOpen: (dn: string) => void
}) {
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set())
  // reducedMotion="user" only stops transforms; edge paths morph their `d`, so stop that here.
  const still = useReducedMotion() ?? false
  const { nodes, width, height } = useMemo(() => layout(buildForest(entries), collapsed), [entries, collapsed])
  const byDn = useMemo(() => new Map(nodes.map((n) => [n.dn, n])), [nodes])
  const box = useRef<HTMLDivElement>(null)
  const [view, setView] = useState<View>({ x: PAD, y: PAD, k: 1 })
  const [focus, setFocus] = useState<string | null>(null)
  const active = focus && byDn.has(focus) ? focus : nodes[0]?.dn

  const fit = useCallback(() => {
    const el = box.current
    if (!el || !width) return
    const k = Math.min(1, (el.clientWidth - PAD * 2) / width, (el.clientHeight - PAD * 2) / height)
    const kk = Math.max(0.35, k)
    setView({ k: kk, x: Math.max(PAD, (el.clientWidth - width * kk) / 2), y: PAD })
  }, [width, height])
  const fitted = useRef(false)
  useLayoutEffect(() => {
    if (fitted.current || !width) return
    fit()
    fitted.current = true
  }, [fit, width])

  const zoom = (factor: number, cx?: number, cy?: number) =>
    setView((v) => {
      const el = box.current!
      const px = cx ?? el.clientWidth / 2, py = cy ?? el.clientHeight / 2
      const k = Math.min(2, Math.max(0.3, v.k * factor))
      return { k, x: px - ((px - v.x) * k) / v.k, y: py - ((py - v.y) * k) / v.k }
    })

  // Wheel zoom needs a non-passive listener to stop the page scrolling.
  useEffect(() => {
    const el = box.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const r = el.getBoundingClientRect()
      zoom(e.deltaY < 0 ? 1.1 : 1 / 1.1, e.clientX - r.left, e.clientY - r.top)
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [])

  const drag = useRef<{ x: number; y: number } | null>(null)

  const toggle = (n: Placed) =>
    n.reports &&
    setCollapsed((s) => {
      const t = new Set(s)
      if (t.has(n.dn)) t.delete(n.dn)
      else t.add(n.dn)
      return t
    })

  // Keep the focused person on screen.
  const reveal = (n: Placed) =>
    setView((v) => {
      const el = box.current!
      const sx = v.x + n.x * v.k, sy = v.y + n.y * v.k
      const inside = sx > 0 && sy > 0 && sx + NODE_W * v.k < el.clientWidth && sy + NODE_H * v.k < el.clientHeight
      return inside ? v : { ...v, x: el.clientWidth / 2 - (n.x + NODE_W / 2) * v.k, y: el.clientHeight / 3 - n.y * v.k }
    })

  const moveTo = (dn: string | undefined) => {
    const n = dn && byDn.get(dn)
    if (!n) return
    setFocus(n.dn)
    reveal(n)
    box.current?.querySelector<HTMLElement>(`[data-dn="${CSS.escape(n.dn)}"]`)?.focus()
  }

  const onKey = (e: KeyboardEvent) => {
    const n = active ? byDn.get(active) : undefined
    if (!n) return
    // The ARIA tree pattern (APG, S6): `nodes` is depth-first with collapsed branches left out,
    // so Up/Down are the previous/next visible node, and Home/End the first/last.
    const i = nodes.indexOf(n)
    switch (e.key) {
      case 'ArrowDown': moveTo(nodes[i + 1]?.dn); break
      case 'ArrowUp': moveTo(nodes[i - 1]?.dn); break
      case 'ArrowRight': // closed: open it; open: go to the first report
        if (n.reports && !n.expanded) toggle(n)
        else if (n.expanded) moveTo(nodes[i + 1]?.dn)
        break
      case 'ArrowLeft': // open: close it; otherwise: go to the manager
        if (n.expanded) toggle(n)
        else moveTo(n.parent)
        break
      case 'Home': moveTo(nodes[0]?.dn); break
      case 'End': moveTo(nodes[nodes.length - 1]?.dn); break
      case 'Enter': onOpen(n.dn); break
      case ' ': toggle(n); break
      case '+': case '=': zoom(1.2); break
      case '-': zoom(1 / 1.2); break
      case '0': fit(); break
      default: return
    }
    e.preventDefault()
  }

  const edge = (n: Placed) => {
    const p = n.parent && byDn.get(n.parent)
    if (!p) return null
    const x1 = p.x + NODE_W / 2, y1 = p.y + NODE_H, x2 = n.x + NODE_W / 2, y2 = n.y
    const mid = y1 + (y2 - y1) / 2
    return `M ${x1} ${y1} V ${mid} H ${x2} V ${y2}`
  }

  return (
    <div className={cn('relative min-h-0 flex-1 overflow-hidden', past && 'ring-4 ring-tide/60 ring-inset')}>
      <div
        ref={box}
        className="absolute inset-0 cursor-grab touch-none select-none active:cursor-grabbing"
        onPointerDown={(e) => {
          if ((e.target as HTMLElement).closest('[role=treeitem]')) return
          drag.current = { x: e.clientX - view.x, y: e.clientY - view.y }
          e.currentTarget.setPointerCapture(e.pointerId)
        }}
        onPointerMove={(e) => drag.current && setView((v) => ({ ...v, x: e.clientX - drag.current!.x, y: e.clientY - drag.current!.y }))}
        onPointerUp={() => (drag.current = null)}
      >
        <div className="absolute top-0 left-0 origin-top-left" style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})` }}>
          <svg className="absolute top-0 left-0 overflow-visible" width={width} height={height} aria-hidden>
            <AnimatePresence>
              {nodes.map((n) => {
                const d = edge(n)
                return d ? (
                  <m.path key={n.dn} initial={{ opacity: 0, d }} animate={{ opacity: 1, d }} exit={{ opacity: 0 }}
                    transition={still ? { duration: 0 } : undefined}
                    fill="none" className="stroke-muted-foreground" strokeWidth={1.5} />
                ) : null
              })}
            </AnimatePresence>
          </svg>
          <div role="tree" aria-label="Who reports to whom" onKeyDown={onKey}>
            <AnimatePresence>
              {nodes.map((n) => {
                const name = first(n.entry, 'cn')
                const left = past && !current.has(n.dn)
                return (
                  <m.div
                    key={n.dn}
                    data-dn={n.dn}
                    role="treeitem"
                    tabIndex={n.dn === active ? 0 : -1}
                    aria-level={n.level}
                    aria-posinset={n.posinset}
                    aria-setsize={n.setsize}
                    aria-expanded={n.reports ? n.expanded : undefined}
                    aria-label={`${name}, ${first(n.entry, 'title')}${n.reports ? `, ${n.reports} direct reports` : ''}${left ? ', has since left' : ''}`}
                    initial={{ opacity: 0, x: n.x, y: n.y, scale: 0.96 }}
                    animate={{ opacity: 1, x: n.x, y: n.y, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.96 }}
                    transition={{ type: 'spring', stiffness: 260, damping: 30 }}
                    onFocus={() => setFocus(n.dn)}
                    onClick={() => onOpen(n.dn)}
                    className={cn(
                      'absolute top-0 left-0 flex cursor-pointer items-center gap-3 rounded-md border bg-card px-3 py-2 shadow-sm outline-none',
                      'hover:border-primary/50 focus-visible:ring-3 focus-visible:ring-ring', // opaque: ≥3:1 (S7)
                      left && 'border-dashed border-muted-foreground/60 bg-muted shadow-none',
                    )}
                    style={{ width: NODE_W, minHeight: NODE_H }}
                  >
                    <m.span layoutId={`avatar-${n.dn}`}><Avatar name={name} /></m.span>
                    <span className="min-w-0 flex-1">
                      <span className="block leading-snug font-medium break-words">{name}</span>
                      <span className="line-clamp-2 text-xs leading-snug text-muted-foreground">{left ? 'Has since left' : first(n.entry, 'title')}</span>
                    </span>
                    {n.reports > 0 && (
                      <button
                        type="button"
                        tabIndex={-1}
                        aria-label={n.expanded ? `Hide ${name}'s reports` : `Show ${name}'s ${n.reports} reports`}
                        onClick={(e) => (e.stopPropagation(), toggle(n))}
                        className="tabular -mr-1 flex items-center gap-0.5 rounded-md px-1.5 py-1 text-xs text-muted-foreground hover:bg-accent"
                      >
                        {n.expanded ? <ChevronDown className="size-3.5" aria-hidden /> : <ChevronRight className="size-3.5" aria-hidden />}
                        {n.reports}
                      </button>
                    )}
                  </m.div>
                )
              })}
            </AnimatePresence>
          </div>
        </div>
      </div>
      <div className="absolute top-3 right-3 flex flex-col gap-1 rounded-lg border bg-card p-1 shadow-sm">
        <Button variant="ghost" size="icon-sm" aria-label="Zoom in" onClick={() => zoom(1.2)}><Plus aria-hidden /></Button>
        <Button variant="ghost" size="icon-sm" aria-label="Zoom out" onClick={() => zoom(1 / 1.2)}><Minus aria-hidden /></Button>
        <Button variant="ghost" size="icon-sm" aria-label="Fit the whole org" onClick={fit}><Maximize aria-hidden /></Button>
      </div>
    </div>
  )
}
