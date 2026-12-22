import { TrendingUpIcon, CrownIcon } from 'lucide-react'
import type { GproAvailableDriver, GproAvailableTD } from '@/lib/gpro/api'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { cn, decodeHtmlEntities } from '@/lib/utils'

function fmt(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—'
  return String(value)
}

/** Barra de OA colorida pela faixa (0-100% da faixa do grupo). */
function OABar({ oa, lower, upper }: { oa: string | undefined; lower: number | null; upper: number | null }) {
  const n = Number(oa)
  if (!Number.isFinite(n) || lower === null || upper === null || upper <= lower) {
    return <span className="text-xs tabular-nums">{fmt(oa)}</span>
  }
  const pct = Math.max(4, Math.min(100, ((n - lower) / (upper - lower)) * 100))
  return (
    <span className="flex items-center gap-2">
      <span className="w-24 overflow-hidden rounded-full bg-muted">
        <span
          className="block h-2 rounded-full bg-gradient-to-r from-emerald-500 to-amber-500"
          style={{ width: `${pct}%` }}
        />
      </span>
      <span className="text-xs font-semibold tabular-nums">{fmt(oa)}</span>
    </span>
  )
}

export function OfficialMarketCardDrivers({
  drivers,
  oa,
  fetchedAt
}: {
  drivers: GproAvailableDriver[]
  oa: { lower?: number; upper?: number } | undefined
  fetchedAt: string | null
}) {
  if (drivers.length === 0) return null
  const lower = Number(oa?.lower ?? NaN)
  const upper = Number(oa?.upper ?? NaN)
  const lo = Number.isFinite(lower) ? lower : null
  const hi = Number.isFinite(upper) ? upper : null

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <span className="flex size-8 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
            <TrendingUpIcon className="size-4" />
          </span>
          Mercado oficial — top 20 disponíveis
        </CardTitle>
        <CardDescription>
          Fonte: API do GPRO (AvailDrivers).
          {fetchedAt && (
            <span className="block text-[11px] text-muted-foreground">
              Atualizado em{' '}
              {new Date(fetchedAt).toLocaleString('pt-BR', {
                timeZone: 'America/Sao_Paulo',
                day: '2-digit',
                month: '2-digit',
                hour: '2-digit',
                minute: '2-digit'
              })}
            </span>
          )}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-xs text-muted-foreground">
                <th className="py-2 pr-3 font-medium">#</th>
                <th className="py-2 pr-3 font-medium">Piloto</th>
                <th className="py-2 pr-3 font-medium">País</th>
                <th className="py-2 pr-3 font-medium">OA</th>
                <th className="py-2 pr-3 font-medium">Idade</th>
                <th className="py-2 pr-3 font-medium">Salário</th>
                <th className="py-2 pr-3 font-medium">Ofertas</th>
                <th className="py-2 font-medium">Shortlist</th>
              </tr>
            </thead>
            <tbody>
              {drivers.map((d, i) => (
                <tr key={d.driId ?? i} className="border-b last:border-0">
                  <td className="py-2 pr-3">
                    <span className={cn(
                      'flex size-6 items-center justify-center rounded-md text-[10px] font-bold',
                      i < 3 ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400' : 'bg-muted text-muted-foreground'
                    )}>
                      {i + 1}
                    </span>
                  </td>
                  <td className="py-2 pr-3 font-medium">{decodeHtmlEntities(d.name ?? '—')}</td>
                  <td className="py-2 pr-3 text-muted-foreground">{d.natCode ? String(d.natCode).toUpperCase() : '—'}</td>
                  <td className="py-2 pr-3"><OABar oa={d.OA} lower={lo} upper={hi} /></td>
                  <td className="py-2 pr-3 tabular-nums">{fmt(d.age)}</td>
                  <td className="py-2 pr-3 tabular-nums">{fmt(d.salary)}</td>
                  <td className="py-2 pr-3 tabular-nums">{fmt(d.offers)}</td>
                  <td className="py-2">
                    {Number(d.inShortlist ?? 0) > 0 ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-600 dark:text-amber-400">
                        <CrownIcon className="size-3" /> Shortlist
                      </span>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  )
}

export function OfficialMarketCardTDs({
  tds,
  oa,
  fetchedAt
}: {
  tds: GproAvailableTD[]
  oa: { lower?: number; upper?: number } | undefined
  fetchedAt: string | null
}) {
  if (tds.length === 0) return null
  const lower = Number(oa?.lower ?? NaN)
  const upper = Number(oa?.upper ?? NaN)
  const lo = Number.isFinite(lower) ? lower : null
  const hi = Number.isFinite(upper) ? upper : null

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <span className="flex size-8 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
            <TrendingUpIcon className="size-4" />
          </span>
          Mercado oficial — top 20 DTs disponíveis
        </CardTitle>
        <CardDescription>
          Fonte: API do GPRO (AvailTDs).
          {fetchedAt && (
            <span className="block text-[11px] text-muted-foreground">
              Atualizado em{' '}
              {new Date(fetchedAt).toLocaleString('pt-BR', {
                timeZone: 'America/Sao_Paulo',
                day: '2-digit',
                month: '2-digit',
                hour: '2-digit',
                minute: '2-digit'
              })}
            </span>
          )}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-xs text-muted-foreground">
                <th className="py-2 pr-3 font-medium">#</th>
                <th className="py-2 pr-3 font-medium">DT</th>
                <th className="py-2 pr-3 font-medium">País</th>
                <th className="py-2 pr-3 font-medium">OA</th>
                <th className="py-2 pr-3 font-medium">Idade</th>
                <th className="py-2 pr-3 font-medium">Salário</th>
                <th className="py-2 pr-3 font-medium">Ofertas</th>
                <th className="py-2 font-medium">Shortlist</th>
              </tr>
            </thead>
            <tbody>
              {tds.map((d, i) => (
                <tr key={d.tdId ?? i} className="border-b last:border-0">
                  <td className="py-2 pr-3">
                    <span className={cn(
                      'flex size-6 items-center justify-center rounded-md text-[10px] font-bold',
                      i < 3 ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400' : 'bg-muted text-muted-foreground'
                    )}>
                      {i + 1}
                    </span>
                  </td>
                  <td className="py-2 pr-3 font-medium">{decodeHtmlEntities(d.name ?? '—')}</td>
                  <td className="py-2 pr-3 text-muted-foreground">{d.natCode ? String(d.natCode).toUpperCase() : '—'}</td>
                  <td className="py-2 pr-3"><OABar oa={d.OA} lower={lo} upper={hi} /></td>
                  <td className="py-2 pr-3 tabular-nums">{fmt(d.age)}</td>
                  <td className="py-2 pr-3 tabular-nums">{fmt(d.salary)}</td>
                  <td className="py-2 pr-3 tabular-nums">{fmt(d.offers)}</td>
                  <td className="py-2">
                    {Number(d.inShortlist ?? 0) > 0 ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-600 dark:text-amber-400">
                        <CrownIcon className="size-3" /> Shortlist
                      </span>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  )
}
