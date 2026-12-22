import { redirect } from 'next/navigation'
import { getCurrentUser } from '@/lib/auth'
import { MarketPlanner } from '@/components/mercado/market-planner'
import { OfficialMarketCardDrivers } from '@/components/mercado/official-market-card'
import { queryMarket } from '@/lib/services/market-cache'
import { getCachedGproPayload } from '@/lib/services/gpro-connection'
import type { GproAvailDriversResponse } from '@/lib/gpro/api'
import type { MarketDriver } from '@/lib/gpro/market'

const DEFAULT_QUERY = {
  kind: 'drivers' as const,
  ranges: {},
  salary: {},
  fee: {},
  offers: {},
  sorts: [],
  limit: 50
}

export default async function MercadoPage() {
  const user = await getCurrentUser()
  if (!user) redirect('/login')

  const [snapshot, availCache] = await Promise.all([
    queryMarket(DEFAULT_QUERY),
    getCachedGproPayload<GproAvailDriversResponse>(user.id, 'avail_drivers').catch(() => null)
  ])

  const avail = availCache?.payload ?? null
  const availDrivers = avail?.drivers ?? []

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Mercado de Pilotos</h1>
        <p className="text-sm text-muted-foreground">
          Filtre e ordene os pilotos disponíveis no mercado do GPRO. Dados baixados
          pelo servidor, sem gastar cota da API.
        </p>
      </div>
      <OfficialMarketCardDrivers drivers={availDrivers} oa={avail?.OA} fetchedAt={availCache?.fetchedAt ?? null} />
      <MarketPlanner
        initial={
          snapshot.total > 0
            ? {
                rows: snapshot.rows as MarketDriver[],
                matched: snapshot.matched,
                total: snapshot.total,
                sourceUpdatedAt: snapshot.sourceUpdatedAt,
                fetchedAt: snapshot.fetchedAt
              }
            : null
        }
      />
    </div>
  )
}
