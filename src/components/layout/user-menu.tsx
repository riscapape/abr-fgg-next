'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { logoutUser } from '@/lib/actions/auth'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { toast } from 'sonner'
import type { SessionProfile } from '@/types'
import { cn } from '@/lib/utils'
import { buttonVariants } from '@/components/ui/button'
import type { GproConnectionState } from '@/lib/services/gpro-connection'

function getInitials(name?: string | null, email?: string) {
  const base = name?.trim() || email?.trim() || 'U'
  const parts = base.split(' ')
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase()
  }
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

/** Pede ao service worker para apagar todos os caches (logout). */
async function clearServiceWorkerCaches() {
  if (!('serviceWorker' in navigator)) return
  try {
    const registration = await navigator.serviceWorker.getRegistration()
    if (registration?.active) {
      registration.active.postMessage({ type: 'CLEAR_CACHES' })
    }
  } catch {
    // Melhor-esforço: nunca bloqueia o logout.
  }
}
export function UserMenu({
  profile,
  gproState = 'pending'
}: {
  profile: SessionProfile
  gproState?: GproConnectionState
}) {
  const router = useRouter()

  async function handleSignOut() {
    try {
      await logoutUser()
    } catch {
      toast.error('Erro ao sair.')
      return
    }
    // Remove as páginas em cache do service worker (contêm dados do usuário
    // atual) antes de sair — importante em navegadores compartilhados.
    await clearServiceWorkerCaches()
    toast.success('Você saiu da conta.')
    router.replace('/login')
    router.refresh()
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={cn(
          buttonVariants({ variant: 'ghost' }),
          'gap-3 px-2'
        )}
      >
        <Avatar className="h-9 w-9">
          <AvatarFallback>
            {getInitials(profile.fullName, profile.email)}
          </AvatarFallback>
        </Avatar>
        <span className="hidden text-sm font-medium md:block">
          {profile.fullName || profile.email}
        </span>
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="font-normal">
            <div className="text-sm font-medium">
              {profile.fullName || 'Usuário'}
            </div>
            <div className="text-xs font-normal text-muted-foreground">
              {profile.email}
            </div>
          </DropdownMenuLabel>
        </DropdownMenuGroup>

        <DropdownMenuSeparator />

        <DropdownMenuGroup>
          <DropdownMenuItem render={<Link href="/account/gpro" />}>
            <span className="flex w-full items-center justify-between gap-2">
              <span className="flex items-center gap-2">
                <span
                  className={cn(
                    'h-2 w-2 rounded-full',
                    gproState === 'connected' && 'bg-green-500',
                    gproState === 'pending' && 'bg-amber-500',
                    gproState === 'error' && 'bg-red-500'
                  )}
                />
                Conexão GPRO
              </span>
              <span className="text-xs text-muted-foreground">
                {gproState === 'connected'
                  ? 'Conectado'
                  : gproState === 'error'
                    ? 'Erro'
                    : 'Pendente'}
              </span>
            </span>
          </DropdownMenuItem>
          <DropdownMenuItem render={<Link href="/account/profile" />}>
            Minha conta
          </DropdownMenuItem>

         {profile.role === 'owner' && (
  <>
    <DropdownMenuItem render={<Link href="/admin/users" />}>
      Usuários
    </DropdownMenuItem>
    <DropdownMenuItem render={<Link href="/admin/seasons" />}>
      Temporadas
    </DropdownMenuItem>
  </>
)}
        </DropdownMenuGroup>

        <DropdownMenuSeparator />

        <DropdownMenuItem
          onClick={handleSignOut}
          className="cursor-pointer text-red-600 focus:text-red-600"
        >
          Sair
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}