'use client'

import { useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { MenuIcon, XIcon } from 'lucide-react'
import { Drawer } from '@base-ui/react/drawer'
import { cn } from '@/lib/utils'
import { navGroups, isGroupActive, isLeafActive, accentFor } from '@/config/nav'

const linkClass = (active: boolean, chip: string) =>
  cn(
    'flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm transition-colors',
    active ? cn('font-semibold', chip) : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground'
  )

export function MobileNav() {
  const pathname = usePathname()
  const [open, setOpen] = useState(false)

  const close = () => setOpen(false)

  return (
    <Drawer.Root open={open} onOpenChange={setOpen}>
      <Drawer.Trigger
        aria-label="Abrir menu"
        className="flex size-9 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted/50 hover:text-foreground md:hidden"
      >
        <MenuIcon className="size-5" />
      </Drawer.Trigger>

      <Drawer.Portal>
        <Drawer.Backdrop className="fixed inset-0 z-50 bg-black/50 transition-opacity duration-200 data-starting-style:opacity-0 data-ending-style:opacity-0" />
        <Drawer.Viewport className="fixed inset-0 z-50 flex justify-end">
          <Drawer.Popup className="flex h-full w-72 max-w-[85vw] flex-col overflow-y-auto border-l bg-background p-4 outline-none transition-transform duration-200 data-starting-style:translate-x-full data-ending-style:translate-x-full">
            <Drawer.Content className="flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <Drawer.Title className="text-base font-semibold">
                  Navegação
                </Drawer.Title>
                <Drawer.Close
                  aria-label="Fechar menu"
                  className="flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-muted/50 hover:text-foreground"
                >
                  <XIcon className="size-4" />
                </Drawer.Close>
              </div>

              {navGroups.map(group => {
                const accent = accentFor(group)
                const GroupIcon = group.icon

                if (group.kind === 'link') {
                  return (
                    <Link
                      key={group.href}
                      href={group.href}
                      onClick={close}
                      className={linkClass(isLeafActive(pathname, group.href), accent.chip)}
                    >
                      <GroupIcon className={cn('size-4', isLeafActive(pathname, group.href) && accent.text)} />
                      {group.label}
                    </Link>
                  )
                }

                const groupActive = isGroupActive(pathname, group.items)
                return (
                  <div key={group.label}>
                    <div
                      className={cn(
                        'flex items-center gap-1.5 px-3 pb-1 text-xs font-medium uppercase tracking-wide',
                        groupActive ? accent.text : 'text-muted-foreground/70'
                      )}
                    >
                      <GroupIcon className="size-3.5" />
                      {group.label}
                    </div>
                    <div className="flex flex-col">
                      {group.items.map(item => {
                        const itemActive = isLeafActive(pathname, item.href)
                        const ItemIcon = item.icon
                        return (
                          <Link
                            key={item.href}
                            href={item.href}
                            onClick={close}
                            className={linkClass(itemActive, accent.chip)}
                          >
                            <ItemIcon className={cn('size-4', itemActive && accent.text)} />
                            {item.label}
                          </Link>
                        )
                      })}
                    </div>
                  </div>
                )
              })}
            </Drawer.Content>
          </Drawer.Popup>
        </Drawer.Viewport>
      </Drawer.Portal>
    </Drawer.Root>
  )
}
