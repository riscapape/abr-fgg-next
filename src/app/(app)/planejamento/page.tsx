import { redirect } from 'next/navigation'
import { and, asc, eq } from 'drizzle-orm'
import Link from 'next/link'
import { db } from '@/db/client'
import { cars, drivers, raceData, seasonPlanRaces, seasonRaces, seasons, tracks } from '@/db/schema'
import { getCurrentUser } from '@/lib/auth'
import { SeasonPlanner, type SavedPlan } from '@/components/planejamento/season-planner'
import { mapCar, mapDriver, mapTrack } from '@/lib/gpro/mappers'
import { Card, CardContent } from '@/components/ui/card'
import { buttonVariants } from '@/components/ui/button'

export default async function PlanejamentoPage() {
  const user = await getCurrentUser()
  if (!user) redirect('/login')

  const [carRows, driverRows, seasonRows, raceRows] = await Promise.all([
    db.select().from(cars).where(eq(cars.user_id, user.id)).limit(1),
    db.select().from(drivers).where(eq(drivers.user_id, user.id)).limit(1),
    db.select({ id: seasons.id }).from(seasons).where(eq(seasons.is_active, true)).limit(1),
    db.select({ pha_p: raceData.pha_p, pha_h: raceData.pha_h, pha_a: raceData.pha_a }).from(raceData).where(eq(raceData.user_id, user.id)).limit(1)
  ])

  const car = carRows[0]
  const driver = driverRows[0]
  const season = seasonRows[0]
  const race = raceRows[0]

  if (!car || !driver || !season) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-semibold">Planejamento</h1>
        <Card>
          <CardContent className="space-y-3 pt-6 text-sm text-muted-foreground">
            <p>Configure a temporada ativa e seus dados para planejar.</p>
            <Link href="/dados" className={buttonVariants()}>
              Ir para Dados
            </Link>
          </CardContent>
        </Card>
      </div>
    )
  }

  const [raceList, planRows] = await Promise.all([
    db
      .select({ race_number: seasonRaces.race_number, race_date: seasonRaces.race_date, track: tracks })
      .from(seasonRaces)
      .innerJoin(tracks, eq(seasonRaces.track_id, tracks.id))
      .where(eq(seasonRaces.season_id, season.id))
      .orderBy(asc(seasonRaces.race_number)),
    db
      .select()
      .from(seasonPlanRaces)
      .where(and(eq(seasonPlanRaces.user_id, user.id), eq(seasonPlanRaces.season_id, season.id)))
  ])

  const races = raceList.map(row => ({
    race_number: row.race_number,
    race_date: row.race_date ?? '',
    track: mapTrack(row.track)
  }))

  const savedPlans: Record<number, SavedPlan> = {}
  for (const plan of planRows) {
    savedPlans[plan.race_number] = {
      ...plan,
      actions: plan.actions as Record<string, number>
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Planejamento da temporada</h1>
        <p className="text-sm text-muted-foreground">
          Simule substituições de peças corrida a corrida. Corridas anteriores
          ficam desabilitadas automaticamente.
        </p>
      </div>

      <SeasonPlanner
        seasonId={season.id}
        car={mapCar(car)}
        driver={mapDriver(driver)}
        races={races}
        savedPlans={savedPlans}
        phaTestes={{
          p: Number(race?.pha_p ?? 0),
          h: Number(race?.pha_h ?? 0),
          a: Number(race?.pha_a ?? 0)
        }}
      />
    </div>
  )
}
