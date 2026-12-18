import Link from 'next/link'
import { redirect } from 'next/navigation'
import type { ReactNode } from 'react'
import { asc, eq } from 'drizzle-orm'
import { db } from '@/db/client'
import { cars, drivers, raceData, seasonRaces, seasons, tires, tracks } from '@/db/schema'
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
import { Separator } from '@/components/ui/separator'
import { CAR_PARTS } from '@/lib/gpro/constants'
import { cn } from '@/lib/utils'
import { calculateOA } from '@/lib/gpro/formulas'
import { mapDriver } from '@/lib/gpro/mappers'
import { GproStatusBanner } from '@/components/account/gpro-status-banner'
import { GproOfficeCard } from '@/components/gpro/gpro-office-card'
import { resolveTyreSupplierName } from '@/lib/gpro/tyre-suppliers'
import type { GproOfficeResponse, GproTyreSuppliersResponse } from '@/lib/gpro/api'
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
  const [y, m, d] = iso.split('-').map(Number)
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

function Stat({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="rounded-md border p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-sm font-medium">{value ?? '—'}</p>
    </div>
  )
}

export default async function DashboardPage() {
  const user = await getCurrentUser()
  if (!user) redirect('/login')

  const [seasonRows, carRows, driverRows, raceDataRows, gproConnection, officeCache] =
    await Promise.all([
      db.select().from(seasons).where(eq(seasons.is_active, true)).limit(1),
      db.select().from(cars).where(eq(cars.user_id, user.id)).limit(1),
      db.select().from(drivers).where(eq(drivers.user_id, user.id)).limit(1),
      db
        .select({
          track_name: tracks.name,
          tire_id: raceData.tire_id
        })
        .from(raceData)
        .leftJoin(tracks, eq(raceData.track_id, tracks.id))
        .where(eq(raceData.user_id, user.id))
        .limit(1),
      getGproConnection(user.id),
      getCachedGproPayload<GproOfficeResponse>(user.id, 'office').catch(() => null)
    ])

  const seasonRow = seasonRows[0]
  const car = carRows[0]
  const driver = driverRows[0]
  const raceDataRow = raceDataRows[0]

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

  // Dia de corrida = dia que TEM corrida no calendário; vira só após 18h BRT.
  // O GPRO mantém a corrida atual no office até ~18h; com o corte em 17h o
  // cartão "Próxima corrida" já mostrava a corrida seguinte entre 17h e 18h.
  const hasRaceToday = races.some(r => r.race_date === today)
  const raceDayPassed = hasRaceToday && hour >= 18

  const nextRace =
    races.find(r => {
      if (!r.race_date) return false
      if (r.race_date === today && raceDayPassed) return false
      return isoToMs(r.race_date) >= todayMs
    }) ?? null

  const nextDays = nextRace?.race_date
    ? Math.round((isoToMs(nextRace.race_date) - todayMs) / DAY_MS)
    : null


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
        </div>
        <Link href="/dados" className={buttonVariants()}>
          Editar Dados
        </Link>
      </div>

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
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <Stat label="Potência" value={nextRace.track?.power_req} />
                  <Stat label="Dirigibilidade" value={nextRace.track?.handling_req} />
                  <Stat label="Aceleração" value={nextRace.track?.acceleration_req} />
                  <Stat label="Curvas" value={nextRace.track?.corners} />
                  <Stat label="Downforce" value={nextRace.track?.downforce} />
                  <Stat label="Ultrapassagem" value={nextRace.track?.overtaking} />
                  <Stat label="Desgaste de pneus" value={nextRace.track?.tire_wear} />
                  <Stat label="Tempo do pit" value={`${nextRace.track?.pit_lane_time}s`} />
                </div>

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
          </CardContent>
        </Card>
       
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