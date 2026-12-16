import Link from 'next/link'
import { redirect } from 'next/navigation'
import { asc, eq } from 'drizzle-orm'
import { db } from '@/db/client'
import { cars, drivers, raceData, seasons, tires, tracks } from '@/db/schema'
import { getCurrentUser } from '@/lib/auth'
import { Card, CardContent } from '@/components/ui/card'
import { buttonVariants } from '@/components/ui/button'
import { TestesPlanner } from '@/components/testes/testes-planner'
import { TestingStintsTable } from '@/components/testes/testing-stints-table'
import { SyncTestingButton } from '@/components/gpro/sync-testing-button'
import { mapCar, mapDriver, mapTire, mapTrack } from '@/lib/gpro/mappers'
import { mapGproTestingStints } from '@/lib/gpro/api-mappers'
import type { GproTestingResponse } from '@/lib/gpro/api'
import { getCachedGproPayload } from '@/lib/services/gpro-connection'
import type { Weather } from '@/lib/gpro/formulas'

export default async function TestesPage() {
  const user = await getCurrentUser()
  if (!user) redirect('/login')

  const [carRows, driverRows, seasonRows, raceRows, tireRows, testingCache] =
    await Promise.all([
      db.select().from(cars).where(eq(cars.user_id, user.id)).limit(1),
      db.select().from(drivers).where(eq(drivers.user_id, user.id)).limit(1),
      db
        .select({ id: seasons.id, test_track_id: seasons.test_track_id })
        .from(seasons)
        .where(eq(seasons.is_active, true))
        .limit(1),
      db
        .select({ test_temp: raceData.test_temp, test_weather: raceData.test_weather, tire_id: raceData.tire_id })
        .from(raceData)
        .where(eq(raceData.user_id, user.id))
        .limit(1),
      db.select().from(tires).orderBy(asc(tires.name)),
      getCachedGproPayload<GproTestingResponse>(user.id, 'testing').catch(() => null)
    ])

  const car = carRows[0]
  const driver = driverRows[0]
  const season = seasonRows[0]
  const race = raceRows[0]

  // Dados reais de teste (cache do endpoint Testing)
  const testingPayload = testingCache?.payload ?? null
  const stints = mapGproTestingStints(testingPayload?.stintsDone)

  const rawTestTemp =
    testingPayload?.temp != null ? String(testingPayload.temp).trim() : ''
  const testTemp =
    rawTestTemp !== '' && !Number.isNaN(Number(rawTestTemp))
      ? Number(rawTestTemp)
      : race?.test_temp != null
        ? Number(race.test_temp)
        : null

  const rawTestWeather =
    testingPayload?.weather != null ? String(testingPayload.weather).trim() : ''
  const testWeather: 'seco' | 'chuva' | null = rawTestWeather
    ? /rain|chuva|storm|thunder|drizzle|shower/i.test(rawTestWeather)
      ? 'chuva'
      : 'seco'
    : ((race?.test_weather as 'seco' | 'chuva' | null) ?? null)

  const testTrackRows = season?.test_track_id
    ? await db.select().from(tracks).where(eq(tracks.id, season.test_track_id)).limit(1)
    : []
  const testTrackRow = testTrackRows[0]
  const selectedTireRows = race?.tire_id
    ? await db.select().from(tires).where(eq(tires.id, race.tire_id)).limit(1)
    : []
  const tireRow = selectedTireRows[0] ?? tireRows[0]

  if (!car || !driver || !testTrackRow) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-semibold">Testes</h1>
        <Card>
          <CardContent className="space-y-3 pt-6 text-sm text-muted-foreground">
            <p>Configure a temporada ativa e seus dados para simular testes.</p>
            <Link href="/dados" className={buttonVariants()}>
              Ir para Dados
            </Link>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Testes</h1>
          <p className="text-sm text-muted-foreground">
            Simule setup, combustível e desgaste de pneus na pista de testes.
          </p>
        </div>
        <SyncTestingButton />
      </div>

      <TestingStintsTable
        stints={stints}
        car={(car ?? null) as Record<string, unknown> | null}
        temp={testTemp}
        weather={testWeather}
        fetchedAt={testingCache?.fetchedAt ?? null}
      />

      <TestesPlanner
        car={mapCar(car)}
        driver={mapDriver(driver)}
        testTrack={mapTrack(testTrackRow)}
        tire={mapTire(tireRow)}
        initialTemp={String(race?.test_temp ?? 0)}
        initialWeather={(race?.test_weather ?? 'seco') as Weather}
      />
    </div>
  )
}
