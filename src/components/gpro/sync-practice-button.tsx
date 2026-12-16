'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { syncPracticeNow } from '@/lib/actions/gpro'
import { toast } from 'sonner'

export function SyncPracticeButton({
  label = 'Sincronizar dados',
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
      const result = await syncPracticeNow()

      if (!result.ok) {
        toast.error(result.error ?? 'Erro ao sincronizar os treinos.')
        return
      }

      toast.success(
        result.laps > 0
          ? `Treinos sincronizados (${result.laps} volta(s) de treino).`
          : 'Treinos sincronizados. Nenhuma volta registrada nesta corrida ainda.'
      )
      router.refresh()
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Erro ao sincronizar os treinos.'
      )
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