import { Badge } from '@/components/ui/badge'
import { CircleCheckIcon, CircleIcon, Building2Icon, DollarSignIcon, HeartPulseIcon, GaugeIcon, FlagIcon, FuelIcon, CircleAlertIcon } from 'lucide-react'
import { CardIcon } from '@/components/ui/card-icon'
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
  const doneCount = office
    ? STATUS_ITEMS.filter(item => isDone(office[item.key])).length
    : 0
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
        <div className="flex items-start gap-3">
          <CardIcon icon={Building2Icon} chip="bg-amber-500/15 text-amber-600 dark:text-amber-400" />
          <div>
            <CardTitle className="flex flex-wrap items-center gap-2">
              Status no GPRO
              {raceLive && (
                <Badge className="bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/30">
                  <FlagIcon className="size-3" /> Corrida em andamento
                </Badge>
              )}
              {endOfSeason && <Badge variant="outline" className="border-sky-500/30 bg-sky-500/10 text-sky-600 dark:text-sky-400">Fim de temporada</Badge>}
              {updating && <Badge className="bg-amber-500/15 border border-amber-500/30 text-amber-600 dark:text-amber-400">Atualização em andamento</Badge>}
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
        </div>
        <SyncNowButton variant="outline" label="Atualizar todos os dados" />
      </CardHeader>

      <CardContent className="space-y-4">
        {office ? (
          <>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-md border bg-gradient-to-br from-emerald-500/10 to-transparent p-3">
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <DollarSignIcon className="size-3.5 text-emerald-500" />
                  Caixa
                </p>
                <p className="text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                  {cash != null ? <Money value={cash} /> : '—'}
                </p>
              </div>
              <div className="rounded-md border bg-gradient-to-br from-sky-500/10 to-transparent p-3">
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <CircleIcon className="size-3.5 text-sky-500" />
                  Piloto
                </p>
                <p className="text-sm font-semibold">{office.driName || '—'}</p>
              </div>
              <div className="rounded-md border bg-gradient-to-br from-rose-500/10 to-transparent p-3">
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <HeartPulseIcon className="size-3.5 text-rose-500" />
                  Energia do piloto
                </p>
                <p className="text-sm font-semibold">
                  {energy != null ? (
                    <span className={cn(
                      'flex items-center gap-2',
                      energy >= 70 ? 'text-emerald-600 dark:text-emerald-400' : energy >= 40 ? 'text-amber-600 dark:text-amber-400' : 'text-rose-600 dark:text-rose-400'
                    )}>
                      {energy}%
                      <span className="h-1.5 w-16 overflow-hidden rounded-full bg-muted">
                        <span className={cn(
                          'block h-full rounded-full',
                          energy >= 70 ? 'bg-emerald-500' : energy >= 40 ? 'bg-amber-500' : 'bg-rose-500'
                        )} style={{ width: `${Math.min(100, energy)}%` }} />
                      </span>
                    </span>
                  ) : '—'}
                </p>
              </div>
              <div className="rounded-md border bg-gradient-to-br from-orange-500/10 to-transparent p-3">
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <FuelIcon className="size-3.5 text-orange-500" />
                  Pneu / fornecedor
                </p>
                <p className="text-sm font-semibold">
                  {office.tyreSupplierId != null
                    ? tyreSupplierName ?? `#${office.tyreSupplierId}`
                    : '—'}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>
                {doneCount} de {STATUS_ITEMS.length} etapas concluídas
              </span>
              <div className="h-1.5 w-24 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-amber-500"
                  style={{ width: `${STATUS_ITEMS.length ? (doneCount / STATUS_ITEMS.length) * 100 : 0}%` }}
                />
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
                      'gap-1',
                      done
                        ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                        : 'border-border text-muted-foreground'
                    )}
                  >
                    {done ? (
                      <CircleCheckIcon className="size-3" />
                    ) : (
                      <CircleIcon className="size-3" />
                    )}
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
