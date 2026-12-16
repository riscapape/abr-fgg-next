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
import { navGroups, isGroupActive, isLeafActive } from '@/config/nav'

const triggerClass = (active: boolean) =>
  cn(
    'flex items-center gap-1 rounded-md px-3 py-2 text-sm transition-colors outline-none',
    active
      ? 'bg-muted font-semibold text-foreground'
      : 'text-muted-foreground hover:bg-muted/50 hover:text-foreground'
  )

export function AppNav() {
  const pathname = usePathname()

  return (
    <nav className="flex flex-wrap items-center gap-1">
      {navGroups.map(group =>
        group.kind === 'link' ? (
          <Link
            key={group.href}
            href={group.href}
            className={cn(triggerClass(isLeafActive(pathname, group.href)))}
          >
            {group.label}
          </Link>
        ) : (
          <DropdownMenu key={group.label}>
            <DropdownMenuTrigger className={triggerClass(isGroupActive(pathname, group.items))}>
              {group.label}
              <ChevronDownIcon className="size-3.5 opacity-60" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="min-w-40">
              {group.items.map(item => (
                <DropdownMenuItem
                  key={item.href}
                  render={<Link href={item.href} />}
                  className={cn(
                    isLeafActive(pathname, item.href) &&
                      'bg-muted/60 font-semibold text-foreground'
                  )}
                >
                  {item.label}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        )
      )}
    </nav>
  )
}