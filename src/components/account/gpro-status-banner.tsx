import Link from 'next/link'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { buttonVariants } from '@/components/ui/button'
import {
  getGproConnectionState,
  type GproConnectionView
} from '@/lib/services/gpro-connection'

/**
 * Banner leve de status da conexão GPRO usado no dashboard.
 * Não expõe ações de conectar/sync — essas ficam na página /account/gpro.
 */
export function GproStatusBanner({
  connection
}: {
  connection: GproConnectionView | null
}) {
  const state = getGproConnectionState(connection)

  if (state === 'connected' && connection) {
    return (
      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-3 pt-6">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-green-500" />
              <span className="text-sm font-medium">GPRO conectado</span>
              <Badge variant="outline" className="border-green-500 text-green-600">
                {connection.name || (connection.managerId ? `#${connection.managerId}` : '—')}
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              {connection.group ? `Grupo ${connection.group}` : 'Sincronização ativa'}
            </p>
          </div>
          <Link
            href="/account/gpro"
            className={buttonVariants({ variant: 'outline', size: 'sm' })}
          >
            Gerenciar
          </Link>
        </CardContent>
      </Card>
    )
  }

  if (state === 'error' && connection) {
    return (
      <Card className="border-destructive/40">
        <CardContent className="space-y-3 pt-6">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-red-500" />
            <span className="text-sm font-medium text-destructive">
              Problema na conexão GPRO
            </span>
          </div>
          {connection.lastError && (
            <p className="text-xs text-muted-foreground">{connection.lastError}</p>
          )}
          <Link href="/account/gpro" className={buttonVariants({ size: 'sm' })}>
            Reconectar
          </Link>
        </CardContent>
      </Card>
    )
  }

  // pending — usuário ainda não conectou o token
  return (
    <Card>
      <CardContent className="space-y-3 pt-6">
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-amber-500" />
          <span className="text-sm font-medium">Conecte sua conta do GPRO</span>
        </div>
        <p className="text-xs text-muted-foreground">
          Conecte seu token pessoal da API do GPRO para sincronizar piloto, carro, clima e testes
          automaticamente.
        </p>
        <Link href="/account/gpro" className={buttonVariants({ size: 'sm' })}>
          Conectar token
        </Link>
      </CardContent>
    </Card>
  )
}