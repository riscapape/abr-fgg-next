import Link from 'next/link'
import { redirect } from 'next/navigation'
import type { ReactNode } from 'react'
import { and, asc, desc, eq } from 'drizzle-orm'
import { CloudRainIcon, FlagIcon, SunIcon } from 'lucide-react'
import { db } from '@/db/client'
import {
  cars,
  drivers,
  qualyResults,
  raceData,
  raceReplays,
  seasonPlanRaces,
  seasonRaces,
  seasons,
  standingsSnapshots,
  technicalDirectors,
  tires,
  tracks,
  type QualyResultRow
} from '@/db/schema'
import { getCurrentUser } from '@/lib/auth'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { buttonVariants } from '@/components/ui/button'
import { Money } from '@/components/ui/compact'
import { Separator } from '@/components/ui/separator'
import { CAR_PARTS } from '@/lib/gpro/constants'
import { cn } from '@/lib/utils'
import {
  calculateAllWear,
  calculateOA,
  calculatePHA,
  PART_SUFFIX_MAP,
  type PartSuffix
} from '@/lib/gpro/formulas'
import { mapCar, mapDriver, mapTrack } from '@/lib/gpro/mappers'
import { decodeReplayForManager, summarizeReplay } from '@/lib/gpro/replay'
import { pickNextRace } from '@/lib/gpro/next-race'
import { GproStatusBanner } from '@/components/account/gpro-status-banner'
import { GproOfficeCard } from '@/components/gpro/gpro-office-card'
import { RaceCountdown } from '@/components/dashboard/race-countdown'
import { GroupStandingsCard } from '@/components/dashboard/group-standings-card'
import { LastRaceCard } from '@/components/dashboard/last-race-card'
import { SponsorsCard } from '@/components/dashboard/sponsors-card'
import { resolveTyreSupplierName } from '@/lib/gpro/tyre-suppliers'
import type {
  GproNegOverviewResponse,
  GproOfficeResponse,
  GproTyreSuppliersResponse
} from '@/lib/gpro/api'
import {
  getCachedGproPayload,
  getGproConnection
} from '@/lib/services/gpro-connection'

const DAY_MS = 86_400_000
const APP_TIMEZONE = 'America/Sao_Paulo'

// "Hoje" (YYYY-MM-DD) + hora atual, sempre no fuso de Brasília
function nowBrazil() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: APP_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    hourCycle: 'h23'
  }).formatToParts(new Date())
  const get = (t: string) => parts.find(p => p.type === t)?.value ?? '0'
  return {
    iso: `${get('year')}-${get('month')}-${get('day')}`,
    hour: Number(get('hour'))
  }
}

// YYYY-MM-DD → ms (meio-dia UTC: seguro p/ formatar em QUALQUER fuso)
function isoToMs(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number)
  return Date.UTC(y, m - 1, d, 12)
}

// Exibição completa sem depender do fuso do servidor
function formatFull(iso: string): string {
  if (!iso) return '—'
  const [y, m, d] = iso.split('-').map(Number)
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) return '—'
  return new Date(Date.UTC(y, m - 1, d, 12)).toLocaleDateString('pt-BR', {
    timeZone: APP_TIMEZONE,
    weekday: 'long',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  })
}



function daysLabel(days: number): string {
  if (days < 0) return 'Concluída'
  if (days === 0) return 'É hoje!'
  if (days === 1) return 'Falta 1 dia'
  return `Faltam ${days} dias`
}

function wearClass(wear: number): string {
  if (wear >= 70) return 'border-red-500 text-red-600'
  if (wear >= 40) return 'border-amber-500 text-amber-600'
  return 'border-green-500 text-green-600'
}

// Cores da adequação do carro (PHA × requisito da pista)
function phaClass(pct: number | null): string {
  if (pct == null) return ''
  if (pct >= 100) return 'text-green-600'
  if (pct >= 90) return 'text-amber-600'
  return 'text-red-600'
}

function toNumber(value: unknown): number | null {
  if (value == null || value === '') return null
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

function Stat({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="rounded-md border p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-sm font-medium">{value ?? '—'}</p>
    </div>
  )
}

function WeatherValue({
  weather,
  temp
}: {
  weather: string | null
  temp: number | null
}) {
  if (weather == null && temp == null) return <>—</>
  const label = weather === 'chuva' ? 'Chuva' : weather === 'seco' ? 'Seco' : null
  return (
    <span className="inline-flex items-center gap-1">
      {weather === 'chuva' ? (
        <CloudRainIcon className="h-3.5 w-3.5 text-primary" />
      ) : (
        <SunIcon className="h-3.5 w-3.5 text-amber-500" />
      )}
      {label}
      {temp != null && `${label ? ' • ' : ''}${temp}°C`}
    </span>
  )
}

export default async function DashboardPage() {
  const user = await getCurrentUser()
  if (!user) redirect('/login')

  const [
    seasonRows,
    carRows,
    driverRows,
    tdRows,
    raceDataRows,
    gproConnection,
    officeCache,
    standingsRows,
    replayRows,
    qualyRows,
    negCache
  ] = await Promise.all([
    db.select().from(seasons).where(eq(seasons.is_active, true)).limit(1),
    db.select().from(cars).where(eq(cars.user_id, user.id)).limit(1),
    db.select().from(drivers).where(eq(drivers.user_id, user.id)).limit(1),
    db.select().from(technicalDirectors).where(eq(technicalDirectors.user_id, user.id)).limit(1),
    db
      .select({
        track_name: tracks.name,
        tire_id: raceData.tire_id,
        ct_risk: raceData.ct_risk,
        q1_temp: raceData.q1_temp,
        q1_weather: raceData.q1_weather,
        q2_temp: raceData.q2_temp,
        q2_weather: raceData.q2_weather,
        race_temp: raceData.race_temp,
        race_weather: raceData.race_weather,
        pha_p: raceData.pha_p,
        pha_h: raceData.pha_h,
        pha_a: raceData.pha_a
      })
      .from(raceData)
      .leftJoin(tracks, eq(raceData.track_id, tracks.id))
      .where(eq(raceData.user_id, user.id))
      .limit(1),
    getGproConnection(user.id),
    getCachedGproPayload<GproOfficeResponse>(user.id, 'office').catch(() => null),
    db
      .select()
      .from(standingsSnapshots)
      .where(eq(standingsSnapshots.user_id, user.id))
      .orderBy(desc(standingsSnapshots.season), desc(standingsSnapshots.collected_at))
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
    getCachedGproPayload<GproNegOverviewResponse>(user.id, 'neg_overview').catch(() => null)
  ])

  const seasonRow = seasonRows[0]
  const car = carRows[0]
  const driver = driverRows[0]
  const tdRow = tdRows[0]
  const tdDisplayName = tdRow
    ? [tdRow.first_name, tdRow.last_name].filter(Boolean).join(' ').trim()
    : ''
  const raceDataRow = raceDataRows[0]
  const standingsRow = standingsRows[0]
  const replayRow = replayRows[0]
  const qualyRow = qualyRows[0]
  const managerId = gproConnection?.managerId ?? null

  let season: (typeof seasonRow & { test_track: { name: string } | null }) | null = null
  if (seasonRow) {
    const testTrackRows = seasonRow.test_track_id
      ? await db.select({ name: tracks.name }).from(tracks).where(eq(tracks.id, seasonRow.test_track_id)).limit(1)
      : []
    season = { ...seasonRow, test_track: testTrackRows[0] ?? null }
  }

  let raceInfo: { track: { name: string } | null; tire: { name: string } | null } | null = null
  if (raceDataRow) {
    const tireRows = raceDataRow.tire_id
      ? await db.select({ name: tires.name }).from(tires).where(eq(tires.id, raceDataRow.tire_id)).limit(1)
      : []
    raceInfo = {
      track: raceDataRow.track_name ? { name: raceDataRow.track_name } : null,
      tire: tireRows[0] ?? null
    }
  }

  // Nome do fornecedor de pneu: cache do endpoint TyreSuppliers (preenchido no
  // sync completo) com fallback para o mapa estático de fornecedores conhecidos.
  const officePayload = officeCache?.payload ?? null
  const tyreSupplierId =
    officePayload?.tyreSupplierId != null ? Number(officePayload.tyreSupplierId) : null
  let tyreSupplierName: string | null = null
  if (tyreSupplierId != null && Number.isFinite(tyreSupplierId)) {
    if (seasonRow?.number != null) {
      const suppliersCache = await getCachedGproPayload<GproTyreSuppliersResponse>(
        user.id,
        'tyre_suppliers',
        { season: seasonRow.number }
      ).catch(() => null)
      tyreSupplierName =
        suppliersCache?.payload?.suppliers?.find(
          s => Number(s.id) === tyreSupplierId
        )?.name ?? null
    }
    tyreSupplierName = resolveTyreSupplierName(tyreSupplierId, tyreSupplierName)
  }

  type RaceRow = {
    race_number: number
    race_date: string
    track: {
      id: string
      name: string
      country: string | null
      power_req: number | null
      handling_req: number | null
      acceleration_req: number | null
      corners: number | null
      downforce: string | null
      overtaking: string | null
      tire_wear: string | null
      pit_lane_time: number | null
    } | null
  }
  let races: RaceRow[] = []
  if (season) {
    const raceRows = await db
      .select({
        race_number: seasonRaces.race_number,
        race_date: seasonRaces.race_date,
        id: tracks.id,
        name: tracks.name,
        country: tracks.country,
        power_req: tracks.power_req,
        handling_req: tracks.handling_req,
        acceleration_req: tracks.acceleration_req,
        downforce: tracks.downforce,
        overtaking: tracks.overtaking,
        tire_wear: tracks.tire_wear,
        pit_lane_time: tracks.pit_lane_time,
        corners: tracks.corners
      })
      .from(seasonRaces)
      .leftJoin(tracks, eq(seasonRaces.track_id, tracks.id))
      .where(eq(seasonRaces.season_id, season.id))
      .orderBy(asc(seasonRaces.race_number))

    races = raceRows.map(row => ({
      race_number: row.race_number,
      race_date: row.race_date ?? '',
      track: row.id && row.name
        ? {
            id: row.id,
            name: row.name,
            country: row.country,
            power_req: row.power_req,
            handling_req: row.handling_req,
            acceleration_req: row.acceleration_req,
            corners: row.corners,
            downforce: row.downforce,
            overtaking: row.overtaking,
            tire_wear: row.tire_wear,
            pit_lane_time: row.pit_lane_time
          }
        : null
    }))
  }

  const { iso: today, hour } = nowBrazil()
  const todayMs = isoToMs(today)

  // O cartão espelha a corrida atual do GPRO (raceNb do cache do office) quando
  // o office está fresco; senão cai no calendário + corte de 18h BRT.
  const nextRace = pickNextRace({
    races,
    today,
    hour,
    activeSeasonNumber: season?.number ?? null,
    office: officePayload,
    officeFetchedAt: officeCache?.fetchedAt ?? null
  })

  const nextDays = nextRace?.race_date
    ? Math.round((isoToMs(nextRace.race_date) - todayMs) / DAY_MS)
    : null

  // ===== Plano da próxima corrida + pista completa (desgaste projetado) =====
  let planRow: (typeof seasonPlanRaces.$inferSelect) | null = null
  let nextTrackRow: (typeof tracks.$inferSelect) | null = null
  if (season && nextRace) {
    const [planResults, trackResults] = await Promise.all([
      db
        .select()
        .from(seasonPlanRaces)
        .where(
          and(
            eq(seasonPlanRaces.user_id, user.id),
            eq(seasonPlanRaces.season_id, season.id),
            eq(seasonPlanRaces.race_number, nextRace.race_number)
          )
        )
        .limit(1),
      nextRace.track?.id
        ? db.select().from(tracks).where(eq(tracks.id, nextRace.track.id)).limit(1)
        : []
    ])
    planRow = planResults[0] ?? null
    nextTrackRow = trackResults[0] ?? null
  }

  const planActionCount = planRow
    ? Object.values(planRow.actions ?? {}).filter(v => Number(v) !== 0).length
    : 0

  // ===== Última corrida (replay + classificatório) =====
  const replayEntries = replayRow
    ? decodeReplayForManager(replayRow.laps, managerId)
    : []
  const replaySummary = summarizeReplay(replayEntries)

  const findQualyPos = (rows: QualyResultRow[] | null | undefined): string | null =>
    managerId && Array.isArray(rows)
      ? rows.find(row => String(row.IDM) === managerId)?.pos ?? null
      : null

  const lastQualy = qualyRow
    ? {
        season: qualyRow.season,
        raceNumber: qualyRow.race_number,
        grid: findQualyPos(qualyRow.sg),
        q1: findQualyPos(qualyRow.q1),
        q2: findQualyPos(qualyRow.q2)
      }
    : null

  // ===== Corrida ao vivo (flag do office) =====
  const raceLive = Number(officePayload?.raceInProgress ?? 0) > 0

  // ===== Adequação do carro: PHA total × requisitos da pista =====
  // PHA total = calculatePHA(níveis das peças) + pontos dos testes (mesma
  // convenção da página de Desgaste/Planejamento — ver api-mappers.ts).
  const phaRows = (() => {
    if (!car) return null
    const base = calculatePHA(mapCar(car))
    const axes = [
      {
        label: 'Potência',
        base: base.p,
        test: raceDataRow?.pha_p,
        req: nextRace?.track?.power_req
      },
      {
        label: 'Dirigibilidade',
        base: base.h,
        test: raceDataRow?.pha_h,
        req: nextRace?.track?.handling_req
      },
      {
        label: 'Aceleração',
        base: base.a,
        test: raceDataRow?.pha_a,
        req: nextRace?.track?.acceleration_req
      }
    ]
    const rows = axes
      .map(a => {
        const testPts = toNumber(a.test) ?? 0
        const total = Math.round(a.base + testPts)
        const req = toNumber(a.req)
        const pct = req != null && req > 0 ? Math.round((total / req) * 100) : null
        return { label: a.label, total, req, pct }
      })
      .filter(r => r.pct != null)
    return rows.length > 0 ? rows : null
  })()

  // ===== Desgaste projetado após a próxima corrida =====
  // Mesma conta do planejador de desgaste: calculateAllWear com o risco CT
  // atual; projeção = desgaste atual + desgaste da corrida (teto de 100%).
  const projectedWear = (() => {
    if (!car || !driver || !nextTrackRow) return null
    const risk = toNumber(raceDataRow?.ct_risk) ?? 0
    const raceWear = calculateAllWear(
      mapTrack(nextTrackRow),
      mapDriver(driver),
      mapCar(car),
      risk
    )
    const suffixByWearField = new Map<string, PartSuffix>()
    for (const suffix of Object.keys(PART_SUFFIX_MAP) as PartSuffix[]) {
      suffixByWearField.set(PART_SUFFIX_MAP[suffix].wear, suffix)
    }
    const rows: { label: string; current: number; projected: number }[] = []
    for (const p of CAR_PARTS) {
      const suffix = suffixByWearField.get(`${p.key}_wear`)
      if (!suffix) continue
      const current = Number(car[`${p.key}_wear`] ?? 0)
      const add = raceWear[suffix] ?? 0
      if (add <= 0) continue
      rows.push({
        label: p.label,
        current,
        projected: Math.min(100, Math.round(current + add))
      })
    }
    rows.sort((a, b) => b.projected - a.projected)
    return rows.length > 0 ? rows.slice(0, 3) : null
  })()

  // ===== Clima da corrida (último sync) =====
  const weather = raceDataRow
    ? {
        raceWeather: raceDataRow.race_weather,
        raceTemp: toNumber(raceDataRow.race_temp),
        q1Weather: raceDataRow.q1_weather,
        q1Temp: toNumber(raceDataRow.q1_temp),
        q2Weather: raceDataRow.q2_weather,
        q2Temp: toNumber(raceDataRow.q2_temp),
        ctRisk: toNumber(raceDataRow.ct_risk)
      }
    : null
  const hasWeather =
    weather != null && (weather.raceTemp != null || weather.raceWeather != null)

  // ===== Progresso da temporada =====
  const seasonProgress =
    races.length > 0
      ? nextRace
        ? Math.min(100, Math.round((nextRace.race_number / races.length) * 100))
        : 100
      : null

  // ===== Contrato do piloto (office) =====
  const driSalary = toNumber(officePayload?.driSalary)
  const driRacesLeft = toNumber(officePayload?.driRacesLeft)

  // ===== Resumo do carro =====
  const levels = CAR_PARTS.map(p => Number(car?.[`${p.key}_lvl`] ?? 0))
  const avgLevel = levels.length
    ? (levels.reduce((a, b) => a + b, 0) / levels.length).toFixed(1)
    : '0'

  const mostWorn = CAR_PARTS.map(p => ({
    label: p.label,
    wear: Number(car?.[`${p.key}_wear`] ?? 0)
  }))
    .sort((a, b) => b.wear - a.wear)
    .slice(0, 4)

  const hasCriticalWear = mostWorn.some(w => w.wear >= 70)

  return (
    <div className="space-y-6">
      {/* ===== Cabeçalho ===== */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">
            Olá, {user.full_name || 'Manager'}
          </h1>
          <p className="text-sm text-muted-foreground">
            {season
              ? `Temporada ${season.number} • Corrida ${nextRace?.race_number ?? '—'} de ${races.length}`
              : 'Nenhuma temporada ativa'}
          </p>
          {seasonProgress != null && (
            <div
              className="mt-2 h-1.5 w-48 overflow-hidden rounded-full bg-muted"
              role="progressbar"
              aria-valuenow={seasonProgress}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Progresso da temporada"
            >
              <div
                className="h-full rounded-full bg-primary"
                style={{ width: `${seasonProgress}%` }}
              />
            </div>
          )}
        </div>
        <Link href="/dados" className={buttonVariants()}>
          Editar Dados
        </Link>
      </div>

      {/* ===== Corrida ao vivo ===== */}
      {raceLive && (
        <Card className="border-primary/40 bg-primary/5">
          <CardContent className="flex flex-wrap items-center justify-between gap-3 pt-6">
            <div className="flex items-center gap-2">
              <FlagIcon className="h-4 w-4 text-primary" />
              <span className="text-sm font-medium">
                Corrida em andamento no GPRO
              </span>
            </div>
            <Link
              href="/corrida"
              className={buttonVariants({ variant: 'outline', size: 'sm' })}
            >
              Acompanhar
            </Link>
          </CardContent>
        </Card>
      )}

      <GproOfficeCard
        office={officePayload}
        fetchedAt={officeCache?.fetchedAt ?? null}
        season={season?.number ?? null}
        race={nextRace?.race_number ?? null}
        tyreSupplierName={tyreSupplierName}
      />

      <div className="grid gap-6 lg:grid-cols-3">
        {/* ===== Próxima corrida ===== */}
        <Card className="lg:col-span-2">
          {nextRace ? (
            <>
              <CardHeader>
                <CardDescription>
                  Próxima corrida • Corrida {nextRace.race_number}
                </CardDescription>
                <CardTitle className="text-3xl">
                  {nextRace.track?.name}
                </CardTitle>
                <CardDescription>
                  {nextRace.track?.country} • {formatFull(nextRace.race_date)} •{' '}
                  <span className="font-semibold text-foreground">
                    {nextDays != null ? daysLabel(nextDays) : ''}
                  </span>
                </CardDescription>
              </CardHeader>
              <CardContent>
                <RaceCountdown
                  office={officePayload}
                  fetchedAt={officeCache?.fetchedAt ?? null}
                />

                <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <Stat label="Potência" value={nextRace.track?.power_req} />
                  <Stat label="Dirigibilidade" value={nextRace.track?.handling_req} />
                  <Stat label="Aceleração" value={nextRace.track?.acceleration_req} />
                  <Stat label="Curvas" value={nextRace.track?.corners} />
                  <Stat label="Downforce" value={nextRace.track?.downforce} />
                  <Stat label="Ultrapassagem" value={nextRace.track?.overtaking} />
                  <Stat label="Desgaste de pneus" value={nextRace.track?.tire_wear} />
                  <Stat label="Tempo do pit" value={`${nextRace.track?.pit_lane_time}s`} />
                </div>

                {phaRows && (
                  <div className="mt-4 rounded-md border p-3">
                    <p className="text-xs text-muted-foreground">
                      Seu PHA × requisito da pista
                    </p>
                    <div className="mt-2 grid grid-cols-3 gap-3">
                      {phaRows.map(r => (
                        <div key={r.label}>
                          <p className="text-xs text-muted-foreground">{r.label}</p>
                          <p className={cn('text-sm font-semibold', phaClass(r.pct))}>
                            {r.pct}%
                          </p>
                          <p className="text-[10px] text-muted-foreground">
                            {r.total} / {r.req ?? '—'}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {hasWeather && weather && (
                  <div className="mt-4 rounded-md border p-3">
                    <p className="text-xs text-muted-foreground">
                      Clima da corrida (último sync)
                    </p>
                    <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-4">
                      <Stat
                        label="Corrida"
                        value={
                          <WeatherValue
                            weather={weather.raceWeather}
                            temp={weather.raceTemp}
                          />
                        }
                      />
                      <Stat
                        label="Qualy 1"
                        value={
                          <WeatherValue
                            weather={weather.q1Weather}
                            temp={weather.q1Temp}
                          />
                        }
                      />
                      <Stat
                        label="Qualy 2"
                        value={
                          <WeatherValue
                            weather={weather.q2Weather}
                            temp={weather.q2Temp}
                          />
                        }
                      />
                      <Stat
                        label="Risco (CT)"
                        value={weather.ctRisk != null ? `${weather.ctRisk}%` : '—'}
                      />
                    </div>
                  </div>
                )}

                <Separator className="my-4" />

                <div className="flex flex-wrap gap-2 text-sm">
                  <Badge variant="outline">
                   Pista selecionada: {raceInfo?.track?.name ?? '—'}
                  </Badge>
                  <Badge variant="outline">
                   Pneu selecionado: {raceInfo?.tire?.name ?? '—'}
                  </Badge>
                  <Badge variant="outline">
                    Pista de testes: {season?.test_track?.name ?? '—'}
                  </Badge>
                  {planRow && (
                    <Badge variant="outline">
                      Plano: risco {planRow.risk} • {planRow.test_laps} volta(s) de
                      teste
                      {planActionCount > 0 &&
                        ` • ${planActionCount} peça(s) planejada(s)`}
                    </Badge>
                  )}
                </div>
              </CardContent>
            </>
          ) : (
            <CardHeader>
              <CardTitle>Próxima corrida</CardTitle>
              <CardDescription>
                {season
                  ? 'Nenhuma corrida futura agendada.'
                  : 'Nenhuma temporada ativa. O owner pode criar uma em Administração → Temporadas.'}
              </CardDescription>
            </CardHeader>
          )}
        </Card>
           {/* ===== Carro ===== */}
        <Card>
          <CardHeader>
            <CardTitle>Carro</CardTitle>
            <CardDescription>
              Nível médio das peças: {avgLevel}
              {hasCriticalWear && (
                <Badge variant="outline" className="ml-2 border-red-500 text-red-600">
                  Atenção ao desgaste!
                </Badge>
              )}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            <p className="text-xs text-muted-foreground">Peças com maior desgaste</p>
            {mostWorn.map(w => (
              <div
                key={w.label}
                className="flex items-center justify-between rounded-md border px-3 py-2 text-sm"
              >
                <span>{w.label}</span>
                <Badge variant="outline" className={wearClass(w.wear)}>
                  {w.wear.toFixed(1)}%
                </Badge>
              </div>
            ))}

            {projectedWear && (
              <>
                <Separator className="my-3" />
                <p className="text-xs text-muted-foreground">
                  Após a corrida {nextRace?.race_number ?? '—'} (projeção)
                </p>
                {projectedWear.map(w => (
                  <div
                    key={w.label}
                    className="flex items-center justify-between rounded-md border px-3 py-2 text-sm"
                  >
                    <span>{w.label}</span>
                    <span className="flex items-center gap-1.5 text-xs">
                      <span className="text-muted-foreground">
                        {Math.round(w.current)}%
                      </span>
                      <span className="text-muted-foreground">→</span>
                      <Badge variant="outline" className={wearClass(w.projected)}>
                        {w.projected}%
                      </Badge>
                    </span>
                  </div>
                ))}
              </>
            )}
          </CardContent>
        </Card>
       
      </div>

      {/* ===== Classificação • Última corrida • Sponsors ===== */}
      <div className="grid gap-6 lg:grid-cols-3">
        <GroupStandingsCard
          entries={standingsRow?.entries ?? null}
          managerId={managerId}
          groupName={standingsRow?.group_name ?? null}
          season={standingsRow?.season ?? null}
        />
        <LastRaceCard
          replay={
            replayRow
              ? {
                  season: replayRow.season,
                  raceNumber: replayRow.race_number,
                  groupName: replayRow.group_name
                }
              : null
          }
          summary={replaySummary}
          qualy={lastQualy}
        />
        <SponsorsCard
          neg={negCache?.payload ?? null}
          fetchedAt={negCache?.fetchedAt ?? null}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* ===== Calendário ===== */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Calendário da Temporada {season?.number ?? ''}</CardTitle>
            <CardDescription>Corridas às terças e sextas</CardDescription>
          </CardHeader>
          <CardContent>
            {races.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nenhuma corrida cadastrada.</p>
            ) : (
              <div className="grid gap-2 sm:grid-cols-2">
                  {races.map(r => {
                  const days = r.race_date
                    ? Math.round((isoToMs(r.race_date) - todayMs) / DAY_MS)
                    : null
                  const isNext = nextRace && r.race_number === nextRace.race_number

                  return (
                    <div
                      key={r.race_number}
                      className={cn(
                        'flex items-center justify-between rounded-md border px-3 py-2 text-sm',
                        isNext && 'border-primary bg-primary/5',
                        days != null && days < 0 && 'opacity-60'
                      )}
                    >
                      <div className="flex items-center gap-2">
                        <span className="w-6 text-xs text-muted-foreground">
                          {String(r.race_number).padStart(2, '0')}
                        </span>
                        <span className="font-medium">{r.track?.name}</span>
                      </div>
                      <div className="text-right text-xs text-muted-foreground">
                        {r.race_date
  ? (() => {
      const [, month, day] = r.race_date.split('-')
      return `${day}/${month}`
    })()
  : '—'}
                        <span className="block">
                          {days != null ? daysLabel(days) : ''}
                        </span>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </CardContent>
        </Card>
        {/* ===== Piloto ===== */}
        <div>
        <Card>
          <CardHeader>
            <CardTitle>Piloto</CardTitle>
            <CardDescription>Resumo dos atributos</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-center justify-between rounded-md border p-3">
              <span className="text-sm text-muted-foreground">Total</span>
              <span className="text-2xl font-semibold">
               {driver ? Math.floor(calculateOA(mapDriver(driver))) : '—'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <Stat label="Concentração" value={driver?.concentration ?? '—'} />
              <Stat label="Talento" value={driver?.talent ?? '—'} />
              <Stat label="Experiência" value={driver?.experience ?? '—'} />
              <Stat label="Resistência" value={driver?.endurance ?? '—'} />
              <Stat
                label="Peso"
                value={driver?.weight_kg != null ? `${driver.weight_kg} kg` : '—'}
              />
              <Stat label="Idade" value={driver?.age ?? '—'} />
            </div>

            {(driSalary != null ||
              driRacesLeft != null ||
              officePayload?.tdName ||
              tdRow) && (
              <>
                <Separator className="my-1" />
                <p className="text-xs text-muted-foreground">Contrato (GPRO)</p>
                <div className="grid grid-cols-2 gap-2">
                  <Stat
                    label="Salário"
                    value={driSalary != null ? <Money value={driSalary} /> : '—'}
                  />
                  <Stat
                    label="Corridas restantes"
                    value={
                      driRacesLeft != null ? (
                        driRacesLeft <= 3 ? (
                          <Badge
                            variant="outline"
                            className="border-amber-500 text-amber-600"
                          >
                            {driRacesLeft} — renovar!
                          </Badge>
                        ) : (
                          driRacesLeft
                        )
                      ) : (
                        '—'
                      )
                    }
                  />
                  <Stat
                    label="Diretor técnico"
                    value={tdDisplayName || officePayload?.tdName || '—'}
                  />
                </div>
                {tdRow && (
                  <>
                    <p className="mt-2 text-xs text-muted-foreground">
                      Diretor técnico — atributos (ZS por peça)
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      <Stat label="OA" value={tdRow.overall ?? '—'} />
                      <Stat label="Experiência" value={tdRow.experience ?? '—'} />
                      <Stat label="P&D Mecânica" value={tdRow.mechanics ?? '—'} />
                      <Stat label="P&D Eletrônica" value={tdRow.electronics ?? '—'} />
                      <Stat label="P&D Aero" value={tdRow.aerodynamics ?? '—'} />
                      <Stat label="Coord. de pit" value={tdRow.pit_coord ?? '—'} />
                    </div>
                  </>
                )}
              </>
            )}
          </CardContent>
        </Card>
        {/* ===== GPRO API ===== */}
        <div className="mt-6">
          <GproStatusBanner connection={gproConnection} />
        </div>
            </div>
      </div>
    </div>
  )
}