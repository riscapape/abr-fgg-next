import { redirect } from 'next/navigation'
import { desc, eq } from 'drizzle-orm'
import { db } from '@/db/client'
import { forumTelemetryExtras, profiles, raceTelemetry, tracks } from '@/db/schema'
import { getCurrentUser } from '@/lib/auth'
import type { ObservedTelemetryInput } from '@/lib/gpro/telemetry'
import { TelemetryBrowser } from '@/components/telemetrias/telemetry-browser'

export default async function TelemetriasPage() {
  const user = await getCurrentUser()
  if (!user) redirect('/login')

  // Por enquanto: apenas as telemetrias do próprio usuário.
  // Para voltar a exibir todas, basta remover o where(eq(raceTelemetry.user_id, ...)).
  const [telemetryRows, profileRows, trackRows, extrasRows] = await Promise.all([
    db
      .select()
      .from(raceTelemetry)
      .where(eq(raceTelemetry.user_id, user.id))
      .orderBy(desc(raceTelemetry.collected_at)),
    db
      .select({ id: profiles.id, full_name: profiles.full_name, email: profiles.email })
      .from(profiles)
      .where(eq(profiles.id, user.id)),
    db.select({ name: tracks.name, lap_length_km: tracks.lap_length_km }).from(tracks),
    db.select().from(forumTelemetryExtras)
  ])

  // Valores observados no fórum (Comb%/Pneu% por volta, km de pneu por stint)
  // para as telemetrias importadas pela extensão coletora.
  const extrasByTelemetryId = new Map(extrasRows.map(row => [row.telemetry_id, row]))
  const observed: Record<string, ObservedTelemetryInput> = {}
  for (const row of telemetryRows) {
    const extras = extrasByTelemetryId.get(row.id)
    if (extras) {
      observed[row.id] = {
        observed_laps: extras.observed_laps,
        stints_observations: extras.stints_observations
      }
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Telemetrias</h1>
        <p className="text-sm text-muted-foreground">
          Suas corridas coletadas — clique em uma linha para o detalhe completo.
        </p>
      </div>
      <TelemetryBrowser
        rows={telemetryRows}
        profiles={profileRows}
        tracks={trackRows}
        observed={observed}
      />
    </div>
  )
}
