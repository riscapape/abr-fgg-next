import Link from 'next/link'
import type { SessionProfile } from '@/types'
import { UserMenu } from '@/components/layout/user-menu'
import { ThemeMenu } from '@/components/layout/theme-menu'
import { SyncButton } from '@/components/gpro/sync-button'
import { AppNav } from '@/components/layout/app-nav'
import { MobileNav } from '@/components/layout/mobile-nav'
import { FlagIcon } from 'lucide-react'
import type { GproConnectionState } from '@/lib/services/gpro-connection'
import { cn } from '@/lib/utils'

export function AppHeader({
  profile,
  gproState = 'pending'
}: {
  profile: SessionProfile
  gproState?: GproConnectionState
}) {
  return (
    <header className="sticky top-0 z-40 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/70">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-2 px-4">
        <div className="flex items-center gap-2">
          <MobileNav />
          <Link href="/" className="group flex items-center gap-2">
            <span className="flex size-8 items-center justify-center rounded-lg bg-gradient-to-br from-rose-500 via-red-500 to-amber-500 text-white shadow-sm">
              <FlagIcon className="size-4" />
            </span>
            <span className="hidden flex-col leading-tight sm:flex">
              <span className="text-sm font-bold tracking-tight">ABR-FGG</span>
              <span className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">GPRO Hub</span>
            </span>
          </Link>
        </div>

        <div className="hidden items-center gap-1 md:flex">
          <AppNav />
        </div>

        <div className="flex items-center gap-1">
          {gproState === 'connected' && <SyncButton />}
          <ThemeMenu />
          <UserMenu profile={profile} gproState={gproState} />
        </div>
      </div>
    </header>
  )
}
