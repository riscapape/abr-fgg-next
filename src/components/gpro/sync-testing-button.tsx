'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { syncTestingNow } from '@/lib/actions/gpro'
import { toast } from 'sonner'

export function SyncTestingButton({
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
      const result = await syncTestingNow()

      if (!result.ok) {
        toast.error(result.error ?? 'Erro ao sincronizar os testes.')
        return
      }

      toast.success(
        result.stints > 0
          ? `Testes sincronizados (${result.stints} stint(s)) e desgaste das peças atualizado.`
          : 'Testes sincronizados. Desgaste das peças atualizado.'
      )
      router.refresh()
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Erro ao sincronizar os testes.'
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