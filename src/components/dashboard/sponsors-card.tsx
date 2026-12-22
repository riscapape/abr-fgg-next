import Link from 'next/link'
import { HandshakeIcon } from 'lucide-react'
import { buttonVariants } from '@/components/ui/button'
import { CardIcon } from '@/components/ui/card-icon'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '@/components/ui/card'
import { Money } from '@/components/ui/compact'
import type { GproNegOverviewResponse } from '@/lib/gpro/api'
import { cn, decodeHtmlEntities } from '@/lib/utils'

function fmtValue(value: unknown): string {
  if (value === null || value === undefined || value === '' || value === '-') return '—'
  const n = Number(value)
  if (!Number.isFinite(n)) return String(value)
  return new Intl.NumberFormat('pt-BR').format(n)
}

/**
 * Resumo de patrocínios para o dashboard, a partir do cache `neg_overview`
 * (mesma fonte da página /sponsors). Negociações e detalhes completos lá.
 */
export function SponsorsCard({
  neg,
  fetchedAt
}: {
  neg: GproNegOverviewResponse | null
  fetchedAt: string | null
}) {
  if (!neg) {
    return (
      <Card>
        <CardHeader className="flex-row items-start gap-3">
          <CardIcon icon={HandshakeIcon} chip="bg-violet-500/15 text-violet-600 dark:text-violet-400" />
          <div>
            <CardTitle className="text-base">Sponsors</CardTitle>
          </div>
        </CardHeader>
        <CardContent className="space-y-3 text-sm text-muted-foreground">
          <p>Nenhum dado de patrocínio em cache ainda.</p>
          <Link href="/sponsors" className={buttonVariants({ variant: 'outline', size: 'sm' })}>
            Abrir Sponsors
          </Link>
        </CardContent>
      </Card>
    )
  }

  const carSpots = neg.carSpots ?? []
  const filled = carSpots.filter(s => Number(s.sponsorId) > 0)
  const negotiations = neg.ongNegs?.length ?? 0
  const taken = Number(neg.carSpotsTaken ?? filled.length)

  return (
    <Card>
      <CardHeader className="flex-row items-start gap-3">
        <CardIcon icon={HandshakeIcon} chip="bg-violet-500/15 text-violet-600 dark:text-violet-400" />
        <div>
          <CardTitle className="text-base">Sponsors</CardTitle>
          <CardDescription>
            {taken} de {carSpots.length} espaço(s) ocupado(s)
            {negotiations > 0 && ` • ${negotiations} negociação(ões) em andamento`}
          </CardDescription>
        </div>
      </CardHeader>
      <CardContent className="space-y-2">
        {filled.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Nenhum espaço de patrocínio ocupado no momento.
          </p>
        ) : (
          filled.slice(0, 4).map((spot, i) => {
            const amount = Number(spot.amount)
            return (
              <div
                key={`${spot.carSpotName}-${i}`}
                className="flex items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm"
              >
                <span className="min-w-0">
                  <span className="block truncate font-medium">
                    {decodeHtmlEntities(spot.name) || '—'}
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    {fmtValue(spot.racesLeft)} corrida(s) • satisfação{' '}
                    {fmtValue(spot.satisfaction)}
                  </span>
                </span>
                {Number.isFinite(amount) && amount > 0 && (
                  <Money value={amount} className="shrink-0 text-xs" />
                )}
              </div>
            )
          })
        )}

        {filled.length > 4 && (
          <p className="text-xs text-muted-foreground">
            +{filled.length - 4} patrocinador(es)
          </p>
        )}

        <div className="pt-1">
          <Link href="/sponsors" className={buttonVariants({ variant: 'outline', size: 'sm' })}>
            Gerenciar patrocínios
          </Link>
        </div>

        {fetchedAt && (
          <p className={cn('text-[10px] text-muted-foreground')}>
            Cache lido em{' '}
            {new Date(fetchedAt).toLocaleString('pt-BR', {
              timeZone: 'America/Sao_Paulo',
              day: '2-digit',
              month: '2-digit',
              hour: '2-digit',
              minute: '2-digit'
            })}
          </p>
        )}
      </CardContent>
    </Card>
  )
}