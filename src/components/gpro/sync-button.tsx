'use client'

import { RefreshCwIcon } from 'lucide-react'
import { buttonVariants } from '@/components/ui/button'
import { useGproSync } from '@/components/gpro/use-gpro-sync'
import { cn } from '@/lib/utils'

/**
 * Botão compacto (ícone) pro header: atualiza TUDO com o GPRO a partir de
 * qualquer página — resolve as telas que não têm botão de sync próprio.
 * O header só o renderiza quando a conexão GPRO está ativa.
 */
export function SyncButton() {
  const { loading, sync } = useGproSync()

  return (
    <button
      type="button"
      onClick={sync}
      disabled={loading}
      aria-label="Atualizar todos os dados do GPRO"
      title="Atualizar todos os dados do GPRO"
      className={cn(buttonVariants({ variant: 'ghost', size: 'icon' }), 'size-9')}
    >
      <RefreshCwIcon
        className={cn('size-4', loading && 'animate-spin')}
        aria-hidden
      />
    </button>
  )
}
