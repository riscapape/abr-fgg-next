'use client'

import { Button } from '@/components/ui/button'
import { useGproSync } from '@/components/gpro/use-gpro-sync'

export function SyncNowButton({
  label = 'Sincronizar agora',
  variant = 'default'
}: {
  label?: string
  variant?: 'default' | 'outline' | 'secondary' | 'ghost'
}) {
  const { loading, sync } = useGproSync()

  return (
    <Button onClick={sync} disabled={loading} variant={variant}>
      {loading ? 'Sincronizando...' : label}
    </Button>
  )
}
