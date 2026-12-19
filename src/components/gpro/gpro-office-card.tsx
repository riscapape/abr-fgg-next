import { Badge } from '@/components/ui/badge'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '@/components/ui/card'
import { Money } from '@/components/ui/compact'
import { Separator } from '@/components/ui/separator'
import { SyncNowButton } from '@/components/gpro/sync-now-button'
import type { GproOfficeResponse } from '@/lib/gpro/api'
import { cn } from '@/lib/utils'

type StatusKey =
  | 'donePractice'
  | 'doneQ1'
  | 'doneQ2'
  | 'doneRaceSetup'
  | 'doneTesting'
  | 'doneDriTrain'
  | 'doneStaffTrain'
  | 'doneCarRepair'
  | 'doneFacilitiesUpdate'

const STATUS_ITEMS: { key: StatusKey; label: string }[] = [
  { key: 'donePractice', label: 'Treino livre' },
  { key: 'doneQ1', label: 'Qualy 1' },
  { key: 'doneQ2', label: 'Qualy 2' },
  { key: 'doneRaceSetup', label: 'Setup de corrida' },
  { key: 'doneTesting', label: 'Testes' },
  { key: 'doneDriTrain', label: 'Treino do piloto' },
  { key: 'doneStaffTrain', label: 'Treino da staff' },
  { key: 'doneCarRepair', label: 'Reparo do carro' },
  { key: 'doneFacilitiesUpdate', label: 'Facilities' }
]

/**
 * "Feito" = valor > 0. Atenção: `donePractice` NÃO é flag 0/1 — a API do GPRO
 * devolve a quantidade de voltas de treino concluídas (ex.: "8"), então comparar
 * com '1' marcava erroneamente como "pendente". Para os demais campos
 * (doneQ1, doneQ2, doneRaceSetup, doneTesting, endOfSeason etc.) a semântica de
 * > 0 equivale à flag 0/1.
 */
function isDone(value: unknown): boolean {
  const n = Number(value ?? 0)
  return Number.isFinite(n) && n > 0
}

function toNum(value: unknown): number | null {
  const n = Number(value)
  return Number.isFinite(n) ? n : null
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

export function GproOfficeCard({
  office,
  fetchedAt,
  season,
  race,
  tyreSupplierName
}: {
  office: GproOfficeResponse | null
  fetchedAt: string | null
  season: number | null
  race: number | null
  tyreSupplierName?: string | null
}) {
  const seasonNumber = toNum(office?.seasonNb) ?? season
  const raceNumber = toNum(office?.raceNb) ?? race
  const energy = toNum(office?.driEnergy)
  const cash = toNum(office?.cash)
  const endOfSeason = isDone(office?.endOfSeason)
  const updating = isDone(office?.updateInProgress)
  const raceLive = isDone(office?.raceInProgress)

  return (
    <Card>
      <CardHeader className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <CardTitle className="flex flex-wrap items-center gap-2">
            Status no GPRO
            {raceLive && <Badge>Corrida em andamento</Badge>}
            {endOfSeason && <Badge variant="outline">Fim de temporada</Badge>}
            {updating && <Badge variant="destructive">Atualização em andamento</Badge>}
          </CardTitle>
          <CardDescription>
            {seasonNumber
              ? `Temporada ${seasonNumber} • Corrida ${raceNumber ?? '—'} • ${
                  office?.trackName ?? 'pista não informada'
                }`
              : 'Atualize para carregar o status do seu escritório.'}
            {fetchedAt ? ` • Lido em ${formatDateTime(fetchedAt)}` : ''}
          </CardDescription>
        </div>
        <SyncNowButton variant="outline" label="Atualizar todos os dados" />
      </CardHeader>

      <CardContent className="space-y-4">
        {office ? (
          <>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-md border p-3">
                <p className="text-xs text-muted-foreground">Caixa</p>
                <p className="text-sm font-semibold">
                  {cash != null ? <Money value={cash} /> : '—'}
                </p>
              </div>
              <div className="rounded-md border p-3">
                <p className="text-xs text-muted-foreground">Piloto</p>
                <p className="text-sm font-semibold">{office.driName || '—'}</p>
              </div>
              <div className="rounded-md border p-3">
                <p className="text-xs text-muted-foreground">Energia do piloto</p>
                <p className="text-sm font-semibold">
                  {energy != null ? `${energy}%` : '—'}
                </p>
              </div>
              <div className="rounded-md border p-3">
                <p className="text-xs text-muted-foreground">Pneu / fornecedor</p>
                <p className="text-sm font-semibold">
                  {office.tyreSupplierId != null
                    ? tyreSupplierName ?? `#${office.tyreSupplierId}`
                    : '—'}
                </p>
              </div>
            </div>

            <Separator />

            <div className="flex flex-wrap gap-2">
              {STATUS_ITEMS.map(item => {
                const done = isDone(office[item.key])
                return (
                  <Badge
                    key={item.key}
                    variant="outline"
                    className={cn(
                      done
                        ? 'border-green-500 text-green-600'
                        : 'text-muted-foreground'
                    )}
                  >
                    {item.label}: {done ? 'feito' : 'pendente'}
                  </Badge>
                )
              })}
            </div>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">
            Nenhum dado do escritório em cache. Conecte sua conta e atualize para
            ver treino, qualy, setup e testes em tempo real.
          </p>
        )}
      </CardContent>
    </Card>
  )
}
