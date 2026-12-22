import { redirect } from 'next/navigation'
import { getCurrentUser } from '@/lib/auth'
import { TdMarketPlanner } from '@/components/mercado/td-market-planner'
import { OfficialMarketCardTDs } from '@/components/mercado/official-market-card'
import { queryMarket } from '@/lib/services/market-cache'
import { getCachedGproPayload } from '@/lib/services/gpro-connection'
import type { GproAvailTDsResponse } from '@/lib/gpro/api'
import type { TdRow } from '@/lib/gpro/market-file'

const DEFAULT_QUERY = {
  kind: 'tds' as const,
  ranges: {},
  salary: {},
  fee: {},
  offers: {},
  sorts: [],
  limit: 20
}

export default async function MercadoDtPage() {
  const user = await getCurrentUser()
  if (!user) redirect('/login')

  const [snapshot, availCache] = await Promise.all([
    queryMarket(DEFAULT_QUERY),
    getCachedGproPayload<GproAvailTDsResponse>(user.id, 'avail_tds').catch(() => null)
  ])

  const avail = availCache?.payload ?? null
  const availTDs = avail?.tds ?? []

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Mercado de Diretores Técnicos</h1>
        <p className="text-sm text-muted-foreground">
          Filtre e ordene os DTs disponíveis no mercado do GPRO. Dados baixados pelo
          servidor, sem gastar cota da API.
        </p>
      </div>
      <OfficialMarketCardTDs tds={availTDs} oa={avail?.OA} fetchedAt={availCache?.fetchedAt ?? null} />
      <TdMarketPlanner
        initial={
          snapshot.total > 0
            ? {
                rows: snapshot.rows as TdRow[],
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
