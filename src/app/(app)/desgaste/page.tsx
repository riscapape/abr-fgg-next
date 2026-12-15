import Link from 'next/link'
import { redirect } from 'next/navigation'
import { asc, eq } from 'drizzle-orm'
import { db } from '@/db/client'
import { cars, drivers, raceData, seasonRaces, seasons, tracks } from '@/db/schema'
import { getCurrentUser } from '@/lib/auth'
import { Card, CardContent } from '@/components/ui/card'
import { buttonVariants } from '@/components/ui/button'
import { WearPlanner } from '@/components/desgaste/wear-planner'
import { mapCar, mapDriver, mapTrack } from '@/lib/gpro/mappers'
import type { TrackFormula } from '@/lib/gpro/formulas'

export default async function DesgastePage() {
  const user = await getCurrentUser()
  if (!user) redirect('/login')

  const [carRows, driverRows, raceRows, seasonRows] = await Promise.all([
    db.select().from(cars).where(eq(cars.user_id, user.id)).limit(1),
    db.select().from(drivers).where(eq(drivers.user_id, user.id)).limit(1),
    db
      .select({
        track_id: raceData.track_id,
        ct_risk: raceData.ct_risk,
        pha_p: raceData.pha_p,
        pha_h: raceData.pha_h,
        pha_a: raceData.pha_a
      })
      .from(raceData)
      .where(eq(raceData.user_id, user.id))
      .limit(1),
    db
      .select({ id: seasons.id, test_track_id: seasons.test_track_id })
      .from(seasons)
      .where(eq(seasons.is_active, true))
      .limit(1)
  ])

  const car = carRows[0]
  const driver = driverRows[0]
  const race = raceRows[0]
  const season = seasonRows[0]

  let tracksList: TrackFormula[] = []
  if (season) {
    const raceTrackRows = await db
      .select({ track: tracks })
      .from(seasonRaces)
      .innerJoin(tracks, eq(seasonRaces.track_id, tracks.id))
      .where(eq(seasonRaces.season_id, season.id))
      .orderBy(asc(seasonRaces.race_number))
    tracksList = raceTrackRows.map(row => mapTrack(row.track))
  }
  if (tracksList.length === 0) {
    const allRows = await db.select().from(tracks).orderBy(asc(tracks.name))
    tracksList = allRows.map(mapTrack)
  }

  let testTrackRow: Record<string, unknown> | null = null
  if (season?.test_track_id) {
    const testRows = await db.select().from(tracks).where(eq(tracks.id, season.test_track_id)).limit(1)
    testTrackRow = (testRows[0] as Record<string, unknown> | undefined) ?? null
  }

  if (!car || !driver) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-semibold">Desgaste</h1>
        <Card>
          <CardContent className="space-y-3 pt-6 text-sm text-muted-foreground">
            <p>Preencha seus dados na página de Dados para planejar o desgaste.</p>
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
      <div>
        <h1 className="text-2xl font-semibold">Desgaste</h1>
        <p className="text-sm text-muted-foreground">
          Planeje substituições de peças, voltas de teste e custos da corrida.
        </p>
      </div>

      <WearPlanner
        car={mapCar(car)}
        driver={mapDriver(driver)}
        tracks={tracksList}
        defaultTrackId={race?.track_id ?? tracksList[0]?.id ?? ''}
        testTrack={testTrackRow ? mapTrack(testTrackRow) : null}
        phaTestes={{
          p: Number(race?.pha_p ?? 0),
          h: Number(race?.pha_h ?? 0),
          a: Number(race?.pha_a ?? 0)
        }}
        defaultRisk={Number(race?.ct_risk ?? 0)}
      />
    </div>
  )
}