import { redirect } from 'next/navigation'
import Link from 'next/link'
import { getCachedGproPayload } from '@/lib/services/gpro-connection'
import type {
  GproAvailableSponsorsResponse,
  GproNegOverviewResponse
} from '@/lib/gpro/api'
import { getCurrentUser } from '@/lib/auth'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '@/components/ui/card'
import { buttonVariants } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { cn, decodeHtmlEntities } from '@/lib/utils'

function fmtValue(value: unknown): string {
  if (value === null || value === undefined || value === '' || value === '-') return '—'
  const n = Number(value)
  if (!Number.isFinite(n)) return String(value)
  return new Intl.NumberFormat('pt-BR').format(n)
}

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  })
}

export default async function SponsorsPage() {
  const user = await getCurrentUser()
  if (!user) redirect('/login')

  const [negCache, availCache] = await Promise.all([
    getCachedGproPayload<GproNegOverviewResponse>(user.id, 'neg_overview').catch(() => null),
    getCachedGproPayload<GproAvailableSponsorsResponse>(user.id, 'avail_sponsors').catch(
      () => null
    )
  ])

  const neg = negCache?.payload ?? null
  const avail = availCache?.payload ?? null
  const carSpots = neg?.carSpots ?? []
  const negotiations = neg?.ongNegs ?? []
  const availableSponsors = avail?.sponsors ?? []
  const taken = Number(neg?.carSpotsTaken ?? carSpots.filter(s => Number(s.sponsorId) > 0).length)

  const hasNothing = !neg && !avail

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Sponsors</h1>
          <p className="text-sm text-muted-foreground">
            Seus patrocínios, negociações em andamento e patrocinadores disponíveis no grupo.
          </p>
        </div>
        {(negCache?.fetchedAt || availCache?.fetchedAt) && (
          <p className="text-xs text-muted-foreground">
            Atualizado em {formatDateTime(negCache?.fetchedAt ?? availCache?.fetchedAt)}
          </p>
        )}
      </div>

      {hasNothing ? (
        <Card>
          <CardContent className="space-y-3 pt-6 text-sm text-muted-foreground">
            <p>
              Nenhum dado de patrocínio ainda. Conecte sua conta e sincronize para importar seus
              patrocínios, negociações e os patrocinadores disponíveis.
            </p>
            <Link href="/dashboard" className={buttonVariants({ size: 'sm' })}>
              Ir para o Dashboard
            </Link>
          </CardContent>
        </Card>
      ) : (
        <>
          {/* ===== Seus patrocinadores (espaços do carro) ===== */}
          {carSpots.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Seus patrocinadores</CardTitle>
                <CardDescription>
                  {taken} de {carSpots.length} espaço(s) de patrocínio ocupado(s).
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {carSpots.map((spot, i) => {
                    const filled = Number(spot.sponsorId) > 0
                    return (
                      <div
                        key={`${spot.carSpotName}-${i}`}
                        className={cn('rounded-md border p-3', !filled && 'opacity-60')}
                      >
                        <p className="text-xs text-muted-foreground">{spot.carSpotName}</p>
                        {filled ? (
                          <>
                            <p className="text-sm font-medium">
                              {decodeHtmlEntities(spot.name) || '—'}
                            </p>
                            <p className="mt-1 text-xs text-muted-foreground">
                              {fmtValue(spot.amount)} · {fmtValue(spot.racesLeft)} corrida(s) ·
                              satisfação {fmtValue(spot.satisfaction)}
                            </p>
                          </>
                        ) : (
                          <p className="text-sm text-muted-foreground">Vago</p>
                        )}
                      </div>
                    )
                  })}
                </div>
              </CardContent>
            </Card>
          )}

          {/* ===== Negociações em andamento ===== */}
          {negotiations.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Negociações em andamento</CardTitle>
                <CardDescription>{negotiations.length} negociação((es).</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b text-left text-xs text-muted-foreground">
                        <th className="py-2 pr-3 font-medium">Patrocinador</th>
                        <th className="py-2 pr-3 font-medium">Progresso</th>
                        <th className="py-2 pr-3 font-medium">Prioridade</th>
                        <th className="py-2 font-medium">Disputada</th>
                      </tr>
                    </thead>
                    <tbody>
                      {negotiations.map((negotiation, i) => {
                        const contested = String(negotiation.contested ?? '').toLowerCase()
                        const isContested =
                          contested === 'yes' || contested === 'sim' || contested === '1'
                        return (
                          <tr
                            key={`${negotiation.sponsorId}-${i}`}
                            className="border-b last:border-0"
                          >
                            <td className="py-2 pr-3 font-medium">
                              {decodeHtmlEntities(negotiation.name) || '—'}
                            </td>
                            <td className="py-2 pr-3">{fmtValue(negotiation.progress)}</td>
                            <td className="py-2 pr-3">{fmtValue(negotiation.priority)}</td>
                            <td className="py-2">
                              {isContested ? (
                                <Badge variant="outline" className="text-[10px]">
                                  sim
                                </Badge>
                              ) : (
                                <span className="text-muted-foreground">não</span>
                              )}
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          )}

          {/* ===== Patrocinadores disponíveis ===== */}
          {availableSponsors.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Patrocinadores disponíveis</CardTitle>
                <CardDescription>
                  {avail?.group ? `Grupo ${avail.group}. ` : ''}
                  {availableSponsors.length} patrocínio(s) listados.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b text-left text-xs text-muted-foreground">
                        <th className="py-2 pr-3 font-medium">Patrocinador</th>
                        <th className="py-2 pr-3 font-medium">País</th>
                        <th className="py-2 pr-3 font-medium">Finanças</th>
                        <th className="py-2 pr-3 font-medium">Expectativas</th>
                        <th className="py-2 pr-3 font-medium">Reputação</th>
                        <th className="py-2 font-medium">Negociação</th>
                      </tr>
                    </thead>
                    <tbody>
                      {availableSponsors.map((sponsor, i) => (
                        <tr
                          key={`${sponsor.sponsorId}-${i}`}
                          className="border-b last:border-0"
                        >
                          <td className="py-2 pr-3 font-medium">
                            {decodeHtmlEntities(sponsor.name) || '—'}
                          </td>
                          <td className="py-2 pr-3 text-muted-foreground">
                            {sponsor.natCode ? String(sponsor.natCode).toUpperCase() : '—'}
                          </td>
                          <td className="py-2 pr-3">{fmtValue(sponsor.finances)}</td>
                          <td className="py-2 pr-3">{fmtValue(sponsor.expectations)}</td>
                          <td className="py-2 pr-3">{fmtValue(sponsor.reputation)}</td>
                          <td className="py-2">{fmtValue(sponsor.negotiation)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          )}
        </>
      )}
    </div>
  )
}