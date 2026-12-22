import { redirect } from 'next/navigation'
import { getCurrentUser } from '@/lib/auth'
import { MarketPlanner } from '@/components/mercado/market-planner'
import { queryMarket } from '@/lib/services/market-cache'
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

  const [snapshot] = await Promise.all([
    queryMarket(DEFAULT_QUERY)
  ])

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Mercado de Pilotos</h1>
        <p className="text-sm text-muted-foreground">
          Filtre e ordene os pilotos disponíveis no mercado do GPRO. Dados baixados
          pelo servidor, sem gastar cota da API.
        </p>
      </div>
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
