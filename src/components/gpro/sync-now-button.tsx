'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { syncGproNow } from '@/lib/actions/gpro'
import { toast } from 'sonner'

export function SyncNowButton({
  label = 'Sincronizar agora',
  variant = 'default'
}: {
  label?: string
  variant?: 'default' | 'outline' | 'secondary' | 'ghost'
}) {
  const router = useRouter()
  const [loading, setLoading] = useState(false)

  async function handleSync() {
    setLoading(true)
    try {
      const result = await syncGproNow()

      if (!result.sync) {
        toast.error(result.error ?? 'Erro ao sincronizar com o GPRO.')
        router.refresh()
        return
      }

      const sync = result.sync
      const savedText = sync.saved.length > 0 ? sync.saved.join(', ') : 'nenhum dado novo'
      const warningsText =
        sync.warnings.length > 0 ? ` Avisos: ${sync.warnings.join(' ')}` : ''

      if (sync.partial || sync.warnings.length > 0) {
        toast.warning(
          `Sync parcial (${savedText}). Cota restante: ${sync.quotaRemaining ?? '—'}.${warningsText}`
        )
      } else {
        toast.success(
          `Sincronizado (${savedText}). Cota restante: ${sync.quotaRemaining ?? '—'}.`
        )
      }
      router.refresh()
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Erro ao sincronizar com o GPRO.'
      )
      router.refresh()
    } finally {
      setLoading(false)
    }
  }

  return (
    <Button onClick={handleSync} disabled={loading} variant={variant}>
      {loading ? 'Sincronizando...' : label}
    </Button>
  )
}
