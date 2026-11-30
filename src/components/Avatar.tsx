import { cn } from '@/lib/utils'
import { initials } from '@/lib/format'

export function Avatar({ name, className }: { name: string; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn('grid size-9 shrink-0 place-items-center rounded-full bg-narra-soft font-heading text-sm font-semibold text-primary', className)}
    >
      {initials(name)}
    </span>
  )
}
