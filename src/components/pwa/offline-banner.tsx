'use client'

import { useOffline } from 'next/offline'
import { WifiOffIcon } from 'lucide-react'

/**
 * Banner global deoffline. `useOffline` (experimental.useOffline) detecta a
 * queda de rede e o Next mantém navegações/Server Actions pendentes,
 * reexecutando-as automaticamente quando a conexão volta.
 */
export function OfflineBanner() {
  const isOffline = useOffline()

  if (!isOffline) return null

  return (
    <div
      role="status"
      className="sticky top-0 z-50 flex items-center justify-center gap-2 border-b border-amber-500/30 bg-amber-500/15 px-4 py-1.5 text-center text-xs font-medium text-amber-700 dark:text-amber-400"
    >
      <WifiOffIcon className="size-3.5 shrink-0" aria-hidden />
      <span>
        Sem conexão — exibindo a última versão. Ações serão reenviadas ao
        reconectar.
      </span>
    </div>
  )
}