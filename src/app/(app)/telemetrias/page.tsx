import { redirect } from 'next/navigation'
import { desc } from 'drizzle-orm'
import { db } from '@/db/client'
import { profiles, raceTelemetry, tracks } from '@/db/schema'
import { getCurrentUser } from '@/lib/auth'
import { TelemetryBrowser } from '@/components/telemetrias/telemetry-browser'

export default async function TelemetriasPage() {
  const user = await getCurrentUser()
  if (!user) redirect('/login')

  const [telemetryRows, profileRows, trackRows] = await Promise.all([
    db.select().from(raceTelemetry).orderBy(desc(raceTelemetry.collected_at)),
    db.select({ id: profiles.id, full_name: profiles.full_name, email: profiles.email }).from(profiles),
    db.select({ name: tracks.name, lap_length_km: tracks.lap_length_km }).from(tracks)
  ])

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Telemetrias</h1>
        <p className="text-sm text-muted-foreground">
          Corridas coletadas por todos os managers — clique em uma linha para o detalhe completo.
        </p>
      </div>
      <TelemetryBrowser
        rows={telemetryRows}
        profiles={profileRows}
        tracks={trackRows}
      />
    </div>
  )
}
