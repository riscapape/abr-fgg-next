import type { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

/** Pill de ícone colorido usado no cabeçalho dos cards. */
export function CardIcon({
  icon: Icon,
  chip,
  className
}: {
  icon: LucideIcon
  chip: string
  className?: string
}) {
  return (
    <span
      className={cn(
        'flex size-9 shrink-0 items-center justify-center rounded-lg',
        chip,
        className
      )}
    >
      <Icon className="size-[1.125rem]" />
    </span>
  )
}
