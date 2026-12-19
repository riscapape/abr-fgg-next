'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  connectGproToken,
  disconnectGproToken,
  syncGproNow
} from '@/lib/actions/gpro'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Separator } from '@/components/ui/separator'
import { toast } from 'sonner'

export type GproConnectionCardProps = {
  name: string | null
  group: string | null
  managerId: string | null
  status: 'ok' | 'token_invalid' | 'error'
  lastSyncAt: string | null
  lastQuotaRemaining: number | null
  lastError: string | null
} | null

function formatDateTime(iso: string | null): string {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  })
}

export function GproConnectionCard({
  connection
}: {
  connection: GproConnectionCardProps
}) {
  const router = useRouter()
  const [token, setToken] = useState('')
  const [loading, setLoading] = useState<'connect' | 'sync' | 'disconnect' | null>(null)

  const isConnected = Boolean(connection)
  const needsReconnect =
    connection?.status === 'token_invalid' || connection?.status === 'error'

  async function handleConnect(event: React.FormEvent) {
    event.preventDefault()
    if (!token.trim()) {
      toast.error('Informe o token da API do GPRO.')
      return
    }

    setLoading('connect')
    try {
      const result = await connectGproToken(token)

      if (!result.ok) {
        toast.error(result.error ?? 'Erro ao conectar com o GPRO.')
        return
      }

      if (result.syncError) {
        toast.error(`Token salvo, mas o sync falhou: ${result.syncError}`)
      } else if (result.sync) {
        const savedText =
          result.sync.saved.length > 0
            ? result.sync.saved.join(', ')
            : 'nenhum dado novo'
        toast.success(
          `GPRO conectado e atualizado (${savedText}). Cota restante: ${
            result.sync.quotaRemaining ?? '—'
          }.`
        )
      }
      setToken('')
      router.refresh()
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Erro ao conectar com o GPRO.'
      )
    } finally {
      setLoading(null)
    }
  }

  async function handleSync() {
    setLoading('sync')
    try {
      const result = await syncGproNow()

      if (!result.sync) {
        toast.error(result.error ?? 'Erro ao atualizar os dados do GPRO.')
        router.refresh()
        return
      }

      const sync = result.sync
      const savedText =
        sync.saved.length > 0 ? sync.saved.join(', ') : 'nenhum dado novo'
      const warningsText =
        sync.warnings.length > 0 ? ` Avisos: ${sync.warnings.join(' ')}` : ''

      if (sync.partial || sync.warnings.length > 0) {
        toast.error(
          `Atualização parcial (${savedText}). Cota restante: ${sync.quotaRemaining ?? '—'}.${warningsText}`
        )
      } else {
        toast.success(
          `Dados atualizados (${savedText}). Cota restante: ${sync.quotaRemaining ?? '—'}.`
        )
      }
      router.refresh()
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Erro ao atualizar os dados do GPRO.'
      )
      router.refresh()
    } finally {
      setLoading(null)
    }
  }

  async function handleDisconnect() {
    if (!window.confirm('Desconectar sua conta do GPRO? O token salvo será apagado.')) {
      return
    }
    setLoading('disconnect')
    try {
      const result = await disconnectGproToken()

      if (!result.ok) {
        toast.error(result.error ?? 'Erro ao desconectar o GPRO.')
        return
      }

      toast.success('Conexão com o GPRO removida.')
      router.refresh()
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Erro ao desconectar o GPRO.'
      )
    } finally {
      setLoading(null)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2">
          Conexão GPRO (API oficial)
          {isConnected && connection?.status === 'ok' && (
            <Badge variant="outline" className="border-green-500 text-green-600">
              Conectado
            </Badge>
          )}
          {isConnected && connection?.status === 'token_invalid' && (
            <Badge variant="destructive">Token inválido</Badge>
          )}
          {isConnected && connection?.status === 'error' && (
            <Badge variant="destructive">Erro na atualização</Badge>
          )}
        </CardTitle>
        <CardDescription>
          Atualiza piloto, carro, PHA, clima da corrida e testes direto da API
          oficial do GPRO, substituindo a extensão do navegador.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        {isConnected && connection ? (
          <>
            <div className="grid gap-2 text-sm sm:grid-cols-2">
              <div className="rounded-md border p-3">
                <p className="text-xs text-muted-foreground">Manager</p>
                <p className="font-medium">
                  {connection.name || '—'}
                  {connection.managerId ? (
                    <span className="text-muted-foreground"> #{connection.managerId}</span>
                  ) : null}
                </p>
              </div>
              <div className="rounded-md border p-3">
                <p className="text-xs text-muted-foreground">Grupo</p>
                <p className="font-medium">{connection.group || '—'}</p>
              </div>
              <div className="rounded-md border p-3">
                <p className="text-xs text-muted-foreground">Último sync</p>
                <p className="font-medium">{formatDateTime(connection.lastSyncAt)}</p>
              </div>
              <div className="rounded-md border p-3">
                <p className="text-xs text-muted-foreground">Cota restante</p>
                <p className="font-medium">
                  {connection.lastQuotaRemaining ?? '—'}
                </p>
              </div>
            </div>

            {connection.lastError && (
              <p className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
                {connection.lastError}
              </p>
            )}

            <div className="flex flex-wrap gap-2">
              <Button onClick={handleSync} disabled={loading !== null}>
                {loading === 'sync' ? 'Atualizando...' : 'Atualizar dados'}
              </Button>
              <Button
                variant="outline"
                onClick={handleDisconnect}
                disabled={loading !== null}
              >
                {loading === 'disconnect' ? 'Desconectando...' : 'Desconectar'}
              </Button>
            </div>

            {needsReconnect && (
              <>
                <Separator />
                <form onSubmit={handleConnect} className="space-y-3">
                  <p className="text-sm text-muted-foreground">
                    Gere um novo token em{' '}
                    <a
                      href="https://app.gpro.net/apiaccess"
                      target="_blank"
                      rel="noreferrer"
                      className="font-medium text-primary underline-offset-4 hover:underline"
                    >
                      app.gpro.net/apiaccess
                    </a>{' '}
                    e cole abaixo para reconectar.
                  </p>
                  <TokenInput token={token} setToken={setToken} />
                  <Button type="submit" disabled={loading !== null}>
                    {loading === 'connect' ? 'Reconectando...' : 'Reconectar token'}
                  </Button>
                </form>
              </>
            )}
          </>
        ) : (
          <form onSubmit={handleConnect} className="space-y-4">
            <ol className="list-decimal space-y-1 pl-4 text-sm text-muted-foreground">
              <li>
                Acesse{' '}
                <a
                  href="https://app.gpro.net/apiaccess"
                  target="_blank"
                  rel="noreferrer"
                  className="font-medium text-primary underline-offset-4 hover:underline"
                >
                  app.gpro.net/apiaccess
                </a>{' '}
                (logado no GPRO);
              </li>
              <li>Gere e copie seu token de acesso à API (somente leitura);</li>
              <li>Cole o token abaixo e clique em conectar.</li>
            </ol>

            <TokenInput token={token} setToken={setToken} />

            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={loading !== null}>
                {loading === 'connect' ? 'Conectando...' : 'Conectar e atualizar'}
              </Button>
              <a
                href="https://app.gpro.net/apiaccess"
                target="_blank"
                rel="noreferrer"
                className={buttonVariants({ variant: 'outline' })}
              >
                Abrir GPRO API Access
              </a>
            </div>

            <p className="text-xs text-muted-foreground">
              O token é armazenado criptografado e usado apenas no servidor para
              leitura dos seus dados no GPRO.
            </p>
          </form>
        )}
      </CardContent>
    </Card>
  )
}

function TokenInput({
  token,
  setToken
}: {
  token: string
  setToken: (value: string) => void
}) {
  return (
    <div className="space-y-2">
      <Label htmlFor="gpro-token">Token da API do GPRO</Label>
      <Input
        id="gpro-token"
        type="password"
        autoComplete="off"
        placeholder="Cole aqui o token gerado em app.gpro.net/apiaccess"
        value={token}
        onChange={event => setToken(event.target.value)}
        required
      />
    </div>
  )
}
