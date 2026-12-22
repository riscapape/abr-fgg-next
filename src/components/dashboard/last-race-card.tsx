import Link from 'next/link'
import { MedalIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { buttonVariants } from '@/components/ui/button'
import { CardIcon } from '@/components/ui/card-icon'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '@/components/ui/card'
import type { ReplaySummary } from '@/lib/gpro/replay'
import { fmtTotalMs } from '@/lib/gpro/replay'

export type LastRaceQualy = {
  season: number
  raceNumber: number
  grid: string | null
  q1: string | null
  q2: string | null
}

function Stat({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-md border p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-sm font-medium">{value ?? '—'}</p>
    </div>
  )
}

/**
 * Resumo da última corrida para o dashboard: resultado do replay (posição,
 * tempo, pits, incidentes) + posições do classificatório mais recente.
 * Detalhes volta a volta ficam na página /corrida.
 */
export function LastRaceCard({
  replay,
  summary,
  qualy
}: {
  replay: { season: number; raceNumber: number; groupName: string | null } | null
  summary: ReplaySummary | null
  qualy: LastRaceQualy | null
}) {
  const hasNothing = !replay && !qualy
  const finished = summary?.finished

  return (
    <Card>
      <CardHeader className="flex-row items-start gap-3">
        <CardIcon icon={MedalIcon} chip="bg-amber-500/15 text-amber-600 dark:text-amber-400" />
        <div>
          <CardTitle className="text-base">Última corrida</CardTitle>
          <CardDescription>
            {replay
              ? `Temporada ${replay.season} • Corrida ${replay.raceNumber}${
                  replay.groupName ? ` • ${replay.groupName}` : ''
                }`
              : 'Replay da última corrida importado do GPRO.'}
          </CardDescription>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {hasNothing ? (
          <>
            <p className="text-sm text-muted-foreground">
              Nenhuma corrida atualizada ainda. Conecte sua conta e atualize para importar o
              replay e o classificatório.
            </p>
            <Link href="/corrida" className={buttonVariants({ variant: 'outline', size: 'sm' })}>
              Abrir Corrida
            </Link>
          </>
        ) : (
          <>
            {summary ? (
              <div className="grid grid-cols-2 gap-2">
                <div className={cn(
                  'rounded-md border p-3',
                  finished ? 'bg-emerald-500/10 border-emerald-500/30' : 'bg-rose-500/10 border-rose-500/30'
                )}>
                  <p className="text-xs text-muted-foreground">Posição final</p>
                  <p className={cn(
                    'text-lg font-semibold',
                    finished ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                  )}>
                    {summary.finished ? summary.finishPosition : 'DNF'}
                  </p>
                </div>
                <Stat label="Tempo total" value={fmtTotalMs(summary.totalTimeMs)} />
                <Stat label="Voltas" value={summary.laps} />
                <Stat label="Pits" value={summary.pitCount} />
                {summary.techProblemCount > 0 && (
                  <Stat label="Problemas técnicos" value={summary.techProblemCount} />
                )}
                {summary.mistakeCount > 0 && (
                  <Stat label="Erros do piloto" value={summary.mistakeCount} />
                )}
              </div>
            ) : (
              replay && (
                <p className="text-sm text-muted-foreground">
                  Replay atualizado, mas sem suas voltas (confira a conta conectada).
                </p>
              )
            )}

            {qualy && (qualy.grid || qualy.q1 || qualy.q2) && (
              <div className="rounded-md border border-violet-500/20 bg-violet-500/5 p-3">
                <p className="text-xs text-muted-foreground">
                  Classificatório (corrida {qualy.raceNumber})
                </p>
                <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm">
                  <span>
                    Grid: <span className="font-semibold text-violet-600 dark:text-violet-300">{qualy.grid ?? '—'}</span>
                  </span>
                  <span>
                    Q1: <span className="font-semibold text-sky-600 dark:text-sky-300">{qualy.q1 ?? '—'}</span>
                  </span>
                  <span>
                    Q2: <span className="font-semibold text-emerald-600 dark:text-emerald-300">{qualy.q2 ?? '—'}</span>
                  </span>
                </div>
              </div>
            )}

            <Link href="/corrida" className={buttonVariants({ variant: 'outline', size: 'sm' })}>
              Ver volta a volta
            </Link>
          </>
        )}
      </CardContent>
    </Card>
  )
}