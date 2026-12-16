import { redirect } from 'next/navigation'
import { asc, eq } from 'drizzle-orm'
import { db } from '@/db/client'
import { cars, drivers, raceData, seasonRaces, seasons, tires, tracks } from '@/db/schema'
import { getCurrentUser } from '@/lib/auth'
import { getGproConnection } from '@/lib/services/gpro-connection'
import { SyncNowButton } from '@/components/gpro/sync-now-button'
import { DadosForm } from '@/components/dados/dados-form'

export default async function DadosPage() {
  const user = await getCurrentUser()
  if (!user) redirect('/login')

  const [raceRows, carRows, driverRows, tireRows, seasonRows, connection] =
    await Promise.all([
      db.select().from(raceData).where(eq(raceData.user_id, user.id)).limit(1),
      db.select().from(cars).where(eq(cars.user_id, user.id)).limit(1),
      db.select().from(drivers).where(eq(drivers.user_id, user.id)).limit(1),
      db.select({ id: tires.id, name: tires.name }).from(tires).orderBy(asc(tires.name)),
      db.select({ id: seasons.id }).from(seasons).where(eq(seasons.is_active, true)).limit(1),
      getGproConnection(user.id)
    ])

  let trackOptions: { id: string; name: string; race_number?: number }[] = []

  if (seasonRows[0]) {
    const raceRows = await db
      .select({
        race_number: seasonRaces.race_number,
        track_id: tracks.id,
        track_name: tracks.name
      })
      .from(seasonRaces)
      .leftJoin(tracks, eq(seasonRaces.track_id, tracks.id))
      .where(eq(seasonRaces.season_id, seasonRows[0].id))
      .orderBy(asc(seasonRaces.race_number))

    trackOptions = raceRows.map(row => ({
      id: row.track_id ?? '',
      name: row.track_name ?? '',
      race_number: row.race_number
    }))
  }

  if (trackOptions.length === 0) {
    const allTracks = await db
      .select({ id: tracks.id, name: tracks.name })
      .from(tracks)
      .orderBy(asc(tracks.name))
    trackOptions = allTracks
  }

  const defaultTrackId =
    trackOptions.find(track => track.race_number === 1)?.id ?? trackOptions[0]?.id ?? ''

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Dados</h1>
          <p className="text-sm text-muted-foreground">
            Preencha os dados da corrida, do carro e do piloto e salve tudo de uma vez.
          </p>
        </div>
        <SyncNowButton />
      </div>

      {/* key com last_sync_at: força o form a remontar com os dados novos após um sync */}
      <DadosForm
        key={connection?.lastSyncAt ?? 'sem-sync'}
        tracks={trackOptions}
        tires={tireRows}
        defaultTrackId={defaultTrackId}
        car={carRows[0] ?? null}
        driver={driverRows[0] ?? null}
        race={raceRows[0] ?? null}
      />
    </div>
  )
}
