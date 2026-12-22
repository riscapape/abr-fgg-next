import { redirect } from 'next/navigation'
import Link from 'next/link'
import { desc, eq } from 'drizzle-orm'
import type { ReactNode } from 'react'
import { TrophyIcon, MedalIcon } from 'lucide-react'
import { db } from '@/db/client'
import {
  gproConnections,
  qualyResults,
  raceReplays,
  raceSetups,
  tracks,
  type QualyResultRow
} from '@/db/schema'
import { getCurrentUser } from '@/lib/auth'
import { getCachedGproPayload } from '@/lib/services/gpro-connection'
import { CardIcon } from '@/components/ui/card-icon'
import type {
  GproRaceSummaryResponse,
  GproTrackProfileResponse
} from '@/lib/gpro/api'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '@/components/ui/card'
import { buttonVariants } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { cn, sanitizeHtml } from '@/lib/utils'
import {
  decodeReplayForManager,
  fmtMs,
  fmtTotalMs,
  summarizeReplay,
  type ReplayLapEntry,
  type ReplaySummary
} from '@/lib/gpro/replay'

function fmt(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—'
  return String(value)
}

function Field({ label, value }: { label: string; value: unknown }) {
  return (
    <div className="rounded-md border p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-sm font-medium">{fmt(value)}</p>
    </div>
  )
}

function SetupGroup({
  title,
  description,
  children
}: {
  title: string
  description?: string
  children: ReactNode
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{title}</CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{children}</div>
      </CardContent>
    </Card>
  )
}

function Incidents({ entry }: { entry: ReplayLapEntry }) {
  const badges: string[] = []
  if (entry.inPits) badges.push('Pit')
  if (entry.techProblem) badges.push('Téc.')
  if (entry.wornTyres) badges.push('Pneu')
  if (entry.driverMistake) badges.push('Erro')
  if (entry.outOfRace) badges.push('Abandonou')
  if (badges.length === 0) return <span className="text-muted-foreground">—</span>
  return (
    <div className="flex flex-wrap gap-1">
      {badges.map(b => (
        <Badge key={b} variant="outline" className="text-[10px]">
          {b}
        </Badge>
      ))}
    </div>
  )
}

function ReplaySummaryCard({
  summary,
  season,
  raceNumber,
  groupName
}: {
  summary: ReplaySummary
  season: number
  raceNumber: number
  groupName: string | null
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">
          Temporada {season} • Corrida {raceNumber}
          {groupName ? ` • ${groupName}` : ''}
        </CardTitle>
        <CardDescription>Seu desempenho nesta corrida.</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          <Field
            label="Posição final"
            value={summary.finished ? summary.finishPosition : 'DNF'}
          />
          <Field label="Tempo total" value={fmtTotalMs(summary.totalTimeMs)} />
          <Field label="Voltas" value={summary.laps} />
          <Field label="Pits" value={summary.pitCount} />
          <Field label="Problemas técnicos" value={summary.techProblemCount} />
          <Field label="Erros do piloto" value={summary.mistakeCount} />
        </div>
      </CardContent>
    </Card>
  )
}

function ReplayTable({ entries }: { entries: ReplayLapEntry[] }) {
  if (entries.length === 0) {
    return (
      <Card>
        <CardContent className="pt-6 text-sm text-muted-foreground">
          O replay foi atualizado, mas não encontramos suas voltas (confira se a conta
          conectada é o manager correto desta corrida).
        </CardContent>
      </Card>
    )
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Volta a volta</CardTitle>
        <CardDescription>
          Tempo da volta = diferença do tempo acumulado. Incidentes sinalizados pelo GPRO.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-xs text-muted-foreground">
                <th className="py-2 pr-3 font-medium">Volta</th>
                <th className="py-2 pr-3 font-medium">Posição</th>
                <th className="py-2 pr-3 font-medium">Tempo volta</th>
                <th className="py-2 pr-3 font-medium">Tempo total</th>
                <th className="py-2 font-medium">Incidentes</th>
              </tr>
            </thead>
            <tbody>
              {entries.map(e => (
                <tr key={e.lapNb} className="border-b last:border-0">
                  <td className="py-2 pr-3 font-medium">{e.lapNb}</td>
                  <td className="py-2 pr-3">{fmt(e.position)}</td>
                  <td className="py-2 pr-3">{fmtMs(e.lapTimeMs)}</td>
                  <td className="py-2 pr-3">{fmtMs(e.raceTimeMs)}</td>
                  <td className="py-2">
                    <Incidents entry={e} />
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

function QualiCard({
  qualy,
  managerId
}: {
  qualy: {
    season: number
    race_number: number
    group_name: string | null
    q1: QualyResultRow[] | null
    q2: QualyResultRow[] | null
    sg: QualyResultRow[] | null
  }
  managerId: string | null
}) {
  const findMe = (rows: QualyResultRow[] | null | undefined) =>
    managerId && Array.isArray(rows)
      ? rows.find(row => String(row.IDM) === managerId) ?? null
      : null

  const meSg = findMe(qualy.sg)
  const meQ2 = findMe(qualy.q2)
  const meQ1 = findMe(qualy.q1)
  const grid = Array.isArray(qualy.sg) ? qualy.sg : []

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Classificatório</CardTitle>
        <CardDescription>
          Temporada {qualy.season} • Corrida {qualy.race_number}
          {qualy.group_name ? ` • ${qualy.group_name}` : ''}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {managerId &&
          (meSg || meQ2 || meQ1 ? (
            <div className="grid grid-cols-3 gap-2">
              <Field label="Largada (grid)" value={meSg?.pos ?? '—'} />
              <Field label="Q2" value={meQ2?.pos ?? '—'} />
              <Field label="Q1" value={meQ1?.pos ?? '—'} />
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              Você não participou deste classificatório — o grid abaixo é do grupo.
            </p>
          ))}

        {grid.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th className="py-2 pr-3 font-medium">Grid</th>
                  <th className="py-2 pr-3 font-medium">Manager</th>
                  <th className="py-2 pr-3 font-medium">País</th>
                  <th className="py-2 pr-3 font-medium">Pneu</th>
                  <th className="py-2 pr-3 font-medium">Tempo</th>
                  <th className="py-2 font-medium">Gap</th>
                </tr>
              </thead>
              <tbody>
                {grid.map((row, i) => {
                  const isMe = managerId != null && String(row.IDM) === managerId
                  return (
                    <tr
                      key={`${row.IDM ?? row.name}-${i}`}
                      className={cn(
                        'border-b last:border-0',
                        isMe && 'bg-primary/5 font-medium'
                      )}
                    >
                      <td className="py-2 pr-3">{fmt(row.pos)}</td>
                      <td className="py-2 pr-3">
                        {sanitizeHtml(row.name) || '—'}
                        {isMe && <Badge className="ml-2 text-[10px]">você</Badge>}
                      </td>
                      <td className="py-2 pr-3 text-muted-foreground">
                        {row.natCode ? String(row.natCode).toUpperCase() : '—'}
                      </td>
                      <td className="py-2 pr-3">{fmt(row.tyre)}</td>
                      <td className="py-2 pr-3">{fmt(row.lapTime)}</td>
                      <td className="py-2">{fmt(row.gap)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            Classificatório atualizado, mas sem dados do grid.
          </p>
        )}
      </CardContent>
    </Card>
  )
}

export default async function CorridaPage() {
  const user = await getCurrentUser()
  if (!user) redirect('/login')

  const [setupRows, replayRows, qualyRows, connectionRows, trackProfileCache, raceSummaryCache] = await Promise.all([
    db
      .select({ setup: raceSetups, trackName: tracks.name })
      .from(raceSetups)
      .leftJoin(tracks, eq(raceSetups.track_id, tracks.id))
      .where(eq(raceSetups.user_id, user.id))
      .orderBy(desc(raceSetups.season), desc(raceSetups.race_number))
      .limit(1),
    db
      .select()
      .from(raceReplays)
      .where(eq(raceReplays.user_id, user.id))
      .orderBy(desc(raceReplays.season), desc(raceReplays.race_number))
      .limit(1),
    db
      .select()
      .from(qualyResults)
      .where(eq(qualyResults.user_id, user.id))
      .orderBy(desc(qualyResults.season), desc(qualyResults.race_number))
      .limit(1),
    db
      .select({ manager_id: gproConnections.gpro_manager_id })
      .from(gproConnections)
      .where(eq(gproConnections.user_id, user.id))
      .limit(1),
    getCachedGproPayload<GproTrackProfileResponse>(user.id, 'track_profile').catch(() => null),
    getCachedGproPayload<GproRaceSummaryResponse>(user.id, 'race_summary').catch(() => null)
  ])

  const setupRow = setupRows[0]
  const setup = setupRow?.setup

  const replay = replayRows[0]
  const qualy = qualyRows[0]
  const managerId = connectionRows[0]?.manager_id ?? null
  const replayEntries = replay ? decodeReplayForManager(replay.laps, managerId) : []
  const summary = summarizeReplay(replayEntries)

  // ——— Recordes da pista (TrackProfile) ———
  const trackProfile = trackProfileCache?.payload ?? null
  const records: Array<{
    kind: 'qualy' | 'race'
    division: string
    lapTime: string | null
    recordHolder: string | null
    country: string | null
    seasonRace: string | null
    date: string | null
  }> = []
  if (trackProfile) {
    const sources: Array<{ kind: 'qualy' | 'race'; record: typeof trackProfile.qualRecord }> = [
      { kind: 'qualy', record: trackProfile.qualRecord },
      { kind: 'race', record: trackProfile.raceRecord }
    ]
    const divKeys = [
      { division: 'allGroups', prefix: 'allGroups' },
      { division: 'mas', prefix: 'mas' },
      { division: 'pro', prefix: 'pro' },
      { division: 'ama', prefix: 'ama' },
      { division: 'roo', prefix: 'roo' }
    ] as const
    for (const { kind, record } of sources) {
      if (!record) continue
      const obj = record as unknown as Record<string, unknown>
      for (const { division, prefix } of divKeys) {
        const pick = (field: string) => {
          const v = obj[`${prefix}${field}`]
          if (v === null || v === undefined) return null
          const t = String(v).trim()
          return t || null
        }
        const lapTime = pick('LapTime')
        const holder = pick('Name')
        if (!lapTime && !holder) continue
        records.push({
          kind,
          division,
          lapTime,
          recordHolder: holder ? sanitizeHtml(holder) : null,
          country: pick('Country'),
          seasonRace: pick('SR') ? sanitizeHtml(pick('SR')) : null,
          date: pick('Date') ? sanitizeHtml(pick('Date')) : null
        })
      }
    }
  }

  // ——— Resumo da corrida (RaceSummary) ———
  const raceSummary = raceSummaryCache?.payload ?? null
  const raceSummaryManagers = raceSummary?.managers ?? []
  const meInSummary = managerId
    ? raceSummaryManagers.find(m => String(m.IDM) === managerId) ?? null
    : null
  const topRace = raceSummaryManagers.slice(0, 5)

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold">Corrida</h1>
        <p className="text-sm text-muted-foreground">
          O replay da sua última corrida e o setup real da próxima, atualizados do GPRO.
        </p>
      </div>

      {/* ===== Última corrida (replay + classificatório) ===== */}
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Última corrida</h2>
        {!replay && !qualy ? (
          <Card>
            <CardContent className="space-y-3 pt-6 text-sm text-muted-foreground">
              <p>
                Nenhuma corrida atualizada ainda. Conecte sua conta e atualize para importar o
                replay e o classificatório da última corrida.
              </p>
              <Link href="/dashboard" className={buttonVariants({ size: 'sm' })}>
                Ir para o Dashboard
              </Link>
            </CardContent>
          </Card>
        ) : (
          <>
            {replay && (
              <>
                {summary && (
                  <ReplaySummaryCard
                    summary={summary}
                    season={replay.season}
                    raceNumber={replay.race_number}
                    groupName={replay.group_name}
                  />
                )}
                <ReplayTable entries={replayEntries} />
              </>
            )}
            {qualy && <QualiCard qualy={qualy} managerId={managerId} />}
          </>
        )}
      </section>

      {/* ===== Resumo da corrida (RaceSummary) ===== */}
      {raceSummary && (
        <section className="space-y-3">
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <MedalIcon className="size-5 text-amber-500" />
            Resumo da corrida
          </h2>
          <div className="grid gap-3 lg:grid-cols-2">
            {meInSummary ? (
              <Card>
                <CardHeader className="flex-row items-start gap-3">
                  <CardIcon icon={TrophyIcon} chip="bg-amber-500/15 text-amber-600 dark:text-amber-400" />
                  <div>
                    <CardTitle className="text-base">Sua performance</CardTitle>
                    <CardDescription>{sanitizeHtml(raceSummary.trackName) || 'Última corrida'} • {sanitizeHtml(raceSummary.group)}</CardDescription>
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    <Field label="Posição" value={meInSummary.pos} />
                    <Field label="Tempo total" value={meInSummary.raceTime} />
                    <Field label="Volta mais rápida" value={meInSummary.bestLapTime} />
                    <Field label="Vel. média" value={meInSummary.avgSpeed} />
                    <Field label="Pits" value={meInSummary.pitStops} />
                    <Field label="Voltas" value={meInSummary.lapsCompleted} />
                  </div>
                </CardContent>
              </Card>
            ) : (
              <Card>
                <CardContent className="space-y-2 pt-6 text-sm text-muted-foreground">
                  <p>Posição sua não encontrada neste resumo (confira a conta conectada).</p>
                </CardContent>
              </Card>
            )}

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Pódio</CardTitle>
                <CardDescription>Top 5 do grupo.</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {topRace.map((m, i) => (
                    <div key={m.IDM ?? i} className="flex items-center justify-between rounded-md border px-3 py-2 text-sm">
                      <span className="flex min-w-0 items-center gap-2">
                        <span className={cn(
                          'w-7 rounded text-center text-[10px] font-bold',
                          i === 0 ? 'bg-amber-500 text-white'
                            : i === 1 ? 'bg-slate-400 text-white'
                              : i === 2 ? 'bg-orange-700 text-white'
                                : 'bg-muted text-muted-foreground'
                        )}>
                          {m.pos ?? i + 1}
                        </span>
                        <span className="truncate font-medium">{sanitizeHtml(m.name) || '—'}</span>
                      </span>
                      <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                        {m.raceTime ?? '—'}
                      </span>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>
        </section>
      )}

      {/* ===== Recordes da pista (TrackProfile) ===== */}
      {records.length > 0 && (
        <section className="space-y-3">
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <TrophyIcon className="size-5 text-emerald-500" />
            Recordes da pista
          </h2>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                {trackProfile?.trackName ? sanitizeHtml(trackProfile.trackName) : 'Pista'}
              </CardTitle>
              <CardDescription>
                {trackProfile?.location ? sanitizeHtml(trackProfile.location) : ''} • {trackProfile?.laps ? `${trackProfile.laps} voltas` : ''}
                {trackProfile?.category ? ` • ${sanitizeHtml(trackProfile.category)}` : ''}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-left text-xs text-muted-foreground">
                      <th className="py-2 pr-3 font-medium">Modalidade</th>
                      <th className="py-2 pr-3 font-medium">Divisão</th>
                      <th className="py-2 pr-3 font-medium">Recorde</th>
                      <th className="py-2 pr-3 font-medium">Dono</th>
                      <th className="py-2 font-medium">País</th>
                    </tr>
                  </thead>
                  <tbody>
                    {records.map((r, i) => (
                      <tr key={`${r.kind}-${r.division}-${i}`} className="border-b last:border-0">
                        <td className="py-2 pr-3">
                          <Badge variant="outline" className={r.kind === 'qualy' ? 'border-violet-500/40 bg-violet-500/10 text-violet-600 dark:text-violet-300' : 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300'}>
                            {r.kind === 'qualy' ? 'Qualy' : 'Corrida'}
                          </Badge>
                        </td>
                        <td className="py-2 pr-3 text-muted-foreground">{r.division}</td>
                        <td className="py-2 pr-3 font-semibold tabular-nums">{sanitizeHtml(r.lapTime) ?? '—'}</td>
                        <td className="py-2 pr-3">{sanitizeHtml(r.recordHolder) ?? '—'}</td>
                        <td className="py-2 text-muted-foreground">{sanitizeHtml(r.country) ?? '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </section>
      )}

      {/* ===== Próxima corrida (setup real) ===== */}
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Próxima corrida — setup</h2>
        {!setup ? (
          <Card>
            <CardContent className="space-y-3 pt-6 text-sm text-muted-foreground">
              <p>
                Nenhum setup atualizado ainda. Atualize para importar o setup real da
                corrida (asas, combustível, paradas, pneus e riscos).
              </p>
            </CardContent>
          </Card>
        ) : (
          <>
            {setupRow?.trackName && (
              <p className="text-sm text-muted-foreground">
                Pista: <span className="font-medium text-foreground">{setupRow.trackName}</span>{' '}
                — Temporada {setup.season}, corrida {setup.race_number}.
              </p>
            )}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              <SetupGroup
                title="Setup do carro"
                description="Ajustes de asa e componentes."
              >
                <Field label="Asa dianteira" value={setup.set_fw_wing} />
                <Field label="Asa traseira" value={setup.set_rw_wing} />
                <Field label="Motor" value={setup.set_engine} />
                <Field label="Freios" value={setup.set_brakes} />
                <Field label="Câmbio" value={setup.set_gear} />
                <Field label="Suspensão" value={setup.set_susp} />
              </SetupGroup>

              <SetupGroup
                title="Combustível e paradas"
                description="Combustível inicial e paradas de abastecimento."
              >
                <Field label="Combustível inicial" value={setup.start_fuel} />
                <Field label="Parada 1" value={setup.fuel_stop_1} />
                <Field label="Parada 2" value={setup.fuel_stop_2} />
                <Field label="Parada 3" value={setup.fuel_stop_3} />
                <Field label="Parada 4" value={setup.fuel_stop_4} />
                <Field label="Parada 5" value={setup.fuel_stop_5} />
              </SetupGroup>

              <SetupGroup title="Pneus">
                <Field label="Pneus iniciais" value={setup.start_tyres} />
                <Field label="Pneus secos" value={setup.dry_tyres} />
                <Field label="Escolha pneu seco" value={setup.dry_tyre_choice} />
                <Field label="Pneus de chuva" value={setup.wet_tyres} />
              </SetupGroup>

              <SetupGroup
                title="Riscos"
                description="Configuração de riscos na corrida."
              >
                <Field label="Ultrapassagem" value={setup.risk_overtake} />
                <Field label="Bloqueio" value={setup.risk_block} />
                <Field label="Limpar pista (seco)" value={setup.risk_clear_dry} />
                <Field label="Limpar pista (chuva)" value={setup.risk_clear_wet} />
                <Field label="Problema técnico" value={setup.risk_tech_prob} />
                <Field label="Risco inicial" value={setup.start_risk} />
              </SetupGroup>

              <SetupGroup title="Boosts">
                <Field label="Boost volta 1" value={setup.boost_lap_1} />
                <Field label="Boost volta 2" value={setup.boost_lap_2} />
                <Field label="Boost volta 3" value={setup.boost_lap_3} />
              </SetupGroup>

              <SetupGroup title="Ajustes extras">
                <Field label="Energia do piloto" value={setup.dri_energy} />
                <Field label="Deixar companheiro passar" value={setup.team_mate_to_let} />
                <Field label="Pit por problema técnico" value={setup.pit_on_tech_prob} />
                <Field label="Esperar pit (chuva, início)" value={setup.wait_pit_start_rain} />
                <Field label="Esperar pit (chuva, fim)" value={setup.wait_pit_stop_rain} />
              </SetupGroup>
            </div>
          </>
        )}
      </section>
    </div>
  )
}