import Link from 'next/link'
import { redirect } from 'next/navigation'
import { eq } from 'drizzle-orm'
import { db } from '@/db/client'
import { cars, drivers, raceData, tires, tracks } from '@/db/schema'
import { getCurrentUser } from '@/lib/auth'
import { Card, CardContent } from '@/components/ui/card'
import { buttonVariants } from '@/components/ui/button'
import { StrategyPlanner } from '@/components/estrategias/strategy-planner'
import { mapCar, mapDriver, mapTire, mapTrack } from '@/lib/gpro/mappers'

export default async function EstrategiasPage() {
  const user = await getCurrentUser()
  if (!user) redirect('/login')

  const [raceRows, carRows, driverRows] = await Promise.all([
    db.select().from(raceData).where(eq(raceData.user_id, user.id)).limit(1),
    db.select().from(cars).where(eq(cars.user_id, user.id)).limit(1),
    db.select().from(drivers).where(eq(drivers.user_id, user.id)).limit(1)
  ])

  const race = raceRows[0]
  const car = carRows[0]
  const driver = driverRows[0]

  const [trackRows, tireRows] = await Promise.all([
    race?.track_id ? db.select().from(tracks).where(eq(tracks.id, race.track_id)).limit(1) : [],
    race?.tire_id ? db.select().from(tires).where(eq(tires.id, race.tire_id)).limit(1) : []
  ])
  const trackRow = trackRows[0]
  const tireRow = tireRows[0]

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Estratégias</h1>
        <p className="text-sm text-muted-foreground">
          {trackRow
            ? `Melhor estratégia para ${trackRow.name} com ${tireRow?.name}.`
            : 'Calcule a melhor estratégia de corrida com os seus dados.'}
        </p>
      </div>

      {!race || !trackRow || !tireRow ? (
        <Card>
          <CardContent className="space-y-3 pt-6 text-sm text-muted-foreground">
            <p>
              Selecione uma pista e um pneu na página de Dados para calcular as
              estratégias de corrida.
            </p>
            <Link href="/dados" className={buttonVariants()}>
              Ir para Dados
            </Link>
          </CardContent>
        </Card>
      ) : (
        <StrategyPlanner
          track={mapTrack(trackRow)}
          tire={mapTire(tireRow)}
          car={mapCar(car)}
          driver={mapDriver(driver)}
          initialTemperature={Number(race.air_temp ?? 0)}
          initialCtMin={0}
          initialCtMax={Number(race.ct_risk ?? 0)}
          initialPitTime={Number(race.pit_time ?? 0)}
          raceTemp={race.race_temp != null ? Number(race.race_temp) : null}
          raceWeather={race.race_weather ?? null}
          q1Temp={race.q1_temp != null ? Number(race.q1_temp) : null}
          q1Weather={race.q1_weather ?? null}
          q2Temp={race.q2_temp != null ? Number(race.q2_temp) : null}
          q2Weather={race.q2_weather ?? null}
          raceTempSlots={[
            { min: race.race_temp_00_30_min, max: race.race_temp_00_30_max },
            { min: race.race_temp_30_60_min, max: race.race_temp_30_60_max },
            { min: race.race_temp_60_90_min, max: race.race_temp_60_90_max },
            { min: race.race_temp_90_120_min, max: race.race_temp_90_120_max }
          ]}
        />
      )}
    </div>
  )
}
