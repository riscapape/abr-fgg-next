import Link from 'next/link'
import { redirect } from 'next/navigation'
import { eq } from 'drizzle-orm'
import { db } from '@/db/client'
import { cars, drivers, raceData, technicalDirectors, tracks } from '@/db/schema'
import { getCurrentUser } from '@/lib/auth'
import { Card, CardContent } from '@/components/ui/card'
import { buttonVariants } from '@/components/ui/button'
import { TreinosPlanner } from '@/components/treinos/treinos-planner'
import { SyncPracticeButton } from '@/components/gpro/sync-practice-button'
import { QualifyReminderBanner } from '@/components/qualys/qualify-reminder-banner'
import { mapCar, mapDriver, mapTD, mapTrack } from '@/lib/gpro/mappers'
import type { Weather } from '@/lib/gpro/formulas'

export default async function TreinosPage() {
  const user = await getCurrentUser()
  if (!user) redirect('/login')

  const [carRows, driverRows, tdRows, raceRows] = await Promise.all([
    db.select().from(cars).where(eq(cars.user_id, user.id)).limit(1),
    db.select().from(drivers).where(eq(drivers.user_id, user.id)).limit(1),
    db.select().from(technicalDirectors).where(eq(technicalDirectors.user_id, user.id)).limit(1),
    db
      .select({
        practice_laps: raceData.practice_laps,
        q1_setup: raceData.q1_setup,
        air_temp: raceData.air_temp,
        q1_temp: raceData.q1_temp,
        q1_weather: raceData.q1_weather,
        q2_temp: raceData.q2_temp,
        q2_weather: raceData.q2_weather,
        race_temp: raceData.race_temp,
        race_weather: raceData.race_weather,
        track_id: raceData.track_id
      })
      .from(raceData)
      .where(eq(raceData.user_id, user.id))
      .limit(1)
  ])

  const car = carRows[0]
  const driver = driverRows[0]
  const tdRow = tdRows[0]
  const race = raceRows[0]
  const td = tdRow ? mapTD(tdRow) : null
  const tdName = tdRow
    ? [tdRow.first_name, tdRow.last_name].filter(Boolean).join(' ').trim() || null
    : null
  const trackRows = race?.track_id
    ? await db.select().from(tracks).where(eq(tracks.id, race.track_id)).limit(1)
    : []
  const trackRow = trackRows[0]
  const raw = race?.practice_laps

  const laps: {
    volta: number
    lapTime: number
    driverError: number
    netTime: number
    fw: number
    rw: number
    engine: number
    brakes: number
    gear: number
    susp: number
    tyreName: string
    comment: string
    comments: string[]
  }[] = []
  if (raw && typeof raw === 'object') {
    for (let i = 1; i <= 8; i++) {
      const l = raw?.[`lap_${i}`] as Record<string, unknown> | undefined
      if (!l) continue
      const net = Number(l.net_time ?? 0)
      if (!net) continue
      laps.push({
        volta: i,
        lapTime: Number(l.lap_time ?? 0),
        driverError: Number(l.driver_error ?? 0),
        netTime: net,
        fw: Number(l.fw ?? 0),
        rw: Number(l.rw ?? 0),
        engine: Number(l.engine ?? 0),
        brakes: Number(l.brakes ?? 0),
        gear: Number(l.gear ?? 0),
        susp: Number(l.susp ?? 0),
        tyreName: String(l.tyre_name ?? ''),
        comment: String(l.comment ?? ''),
        comments: Array.isArray(l.comments)
          ? (l.comments as unknown[]).map(String)
          : l.comment
            ? [String(l.comment)]
            : []
      })
    }
  }

 if (!car || !driver || !trackRow) {
    return (
      <div className="space-y-6">
       <h1 className="text-2xl font-semibold">Qualys</h1>
        <QualifyReminderBanner userId={user.id} />
        <Card>
          <CardContent className="space-y-3 pt-6 text-sm text-muted-foreground">
            <p>
              Faça voltas de treino no GPRO e use o botão “Atualizar dados”
              para importá-las e refinar o setup aqui.
            </p>
            <div className="flex flex-wrap gap-2">
              <Link href="/dados" className={buttonVariants()}>Ir para Dados</Link>
              <SyncPracticeButton variant="outline" />
            </div>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Treinos</h1>
          <p className="text-sm text-muted-foreground">
            Refine o setup volta a volta (zona de satisfação do piloto + split de asas).
          </p>
        </div>
        <SyncPracticeButton />
      </div>
      <QualifyReminderBanner userId={user.id} />
            <TreinosPlanner
        car={mapCar(car)}
        driver={mapDriver(driver)}
        td={td}
        tdName={tdName}
        track={mapTrack(trackRow)}
        laps={laps}
        q1ActualSetup={race?.q1_setup ?? null}
        q1Temp={Number(race?.q1_temp ?? 0)}
          q1Weather={(race?.q1_weather ?? 'seco') as Weather}
          q2Temp={Number(race?.q2_temp ?? 0)}
          q2Weather={(race?.q2_weather ?? 'seco') as Weather}
          raceTemp={Number(race?.air_temp ?? 0)}
          raceWeather={(race?.race_weather ?? 'seco') as Weather}
      />
    </div>
  )
}