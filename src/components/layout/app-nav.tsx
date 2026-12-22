'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { ChevronDownIcon } from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'
import { navGroups, isGroupActive, isLeafActive, accentFor } from '@/config/nav'

const triggerClass = (active: boolean, chip: string) =>
  cn(
    'flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm transition-colors outline-none',
    active ? cn('font-semibold', chip) : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground'
  )

export function AppNav() {
  const pathname = usePathname()

  return (
    <nav className="flex flex-wrap items-center gap-1">
      {navGroups.map(group => {
        const accent = accentFor(group)
        const Icon = group.icon

        if (group.kind === 'link') {
          const active = isLeafActive(pathname, group.href)
          return (
            <Link
              key={group.href}
              href={group.href}
              className={triggerClass(active, accent.chip)}
            >
              <Icon className={cn('size-4', active && accent.text)} />
              {group.label}
            </Link>
          )
        }

        const active = isGroupActive(pathname, group.items)
        return (
          <DropdownMenu key={group.label}>
            <DropdownMenuTrigger className={triggerClass(active, accent.chip)}>
              <Icon className={cn('size-4', active && accent.text)} />
              {group.label}
              <ChevronDownIcon className="size-3.5 opacity-60" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="min-w-44">
              {group.items.map(item => {
                const itemActive = isLeafActive(pathname, item.href)
                const ItemIcon = item.icon
                return (
                  <DropdownMenuItem
                    key={item.href}
                    render={<Link href={item.href} />}
                    className={cn(
                      'flex items-center gap-2',
                      itemActive && cn('font-semibold', accent.chip)
                    )}
                  >
                    <ItemIcon className={cn('size-4', itemActive && accent.text)} />
                    {item.label}
                  </DropdownMenuItem>
                )
              })}
            </DropdownMenuContent>
          </DropdownMenu>
        )
      })}
    </nav>
  )
}
