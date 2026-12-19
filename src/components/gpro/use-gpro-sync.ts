'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { syncGproNow } from '@/lib/actions/gpro'
import { toast } from 'sonner'

/**
 * Dispara o sync completo com o GPRO (`syncGproNow`) e dá feedback via toast.
 * Reuso entre o botão de texto (SyncNowButton) e o botão de ícone do header,
 * pra não duplicar a lógica de sync/refresh/feedback.
 */
export function useGproSync() {
  const router = useRouter()
  const [loading, setLoading] = useState(false)

  async function sync() {
    setLoading(true)
    try {
      const result = await syncGproNow()

      if (!result.sync) {
        toast.error(result.error ?? 'Erro ao atualizar os dados do GPRO.')
        router.refresh()
        return
      }

      const s = result.sync
      const savedText = s.saved.length > 0 ? s.saved.join(', ') : 'nenhum dado novo'
      const warningsText =
        s.warnings.length > 0 ? ` Avisos: ${s.warnings.join(' ')}` : ''

      if (s.partial || s.warnings.length > 0) {
        toast.warning(
          `Atualização parcial (${savedText}). Cota restante: ${s.quotaRemaining ?? '—'}.${warningsText}`
        )
      } else {
        toast.success(
          `Dados atualizados (${savedText}). Cota restante: ${s.quotaRemaining ?? '—'}.`
        )
      }
      router.refresh()
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Erro ao atualizar os dados do GPRO.'
      )
      router.refresh()
    } finally {
      setLoading(false)
    }
  }

  return { loading, sync }
}
