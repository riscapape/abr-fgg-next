import Link from 'next/link'
import type { SessionProfile } from '@/types'
import { UserMenu } from '@/components/layout/user-menu'
import { ThemeMenu } from '@/components/layout/theme-menu'
import { SyncButton } from '@/components/gpro/sync-button'
import { AppNav } from '@/components/layout/app-nav'
import { MobileNav } from '@/components/layout/mobile-nav'
import type { GproConnectionState } from '@/lib/services/gpro-connection'

export function AppHeader({
  profile,
  gproState = 'pending'
}: {
  profile: SessionProfile
  gproState?: GproConnectionState
}) {
  return (
    <header className="border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-2 px-4">
        <div className="flex items-center gap-2">
          <MobileNav />
          <Link href="/" className="text-base font-semibold">
            ABR-FGG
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