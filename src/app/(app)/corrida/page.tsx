import { redirect } from 'next/navigation'
import Link from 'next/link'
import { desc, eq } from 'drizzle-orm'
import type { ReactNode } from 'react'
import { db } from '@/db/client'
import { raceSetups, tracks } from '@/db/schema'
import { getCurrentUser } from '@/lib/auth'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '@/components/ui/card'
import { buttonVariants } from '@/components/ui/button'

function fmt(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—'
  return String(value)
}

function Field({ label, value }: { label: string; value: unknown }) {
  return (
    <div className="rounded-md border p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-sm font-medium">{fmt(value)}</p>
    </div>
  )
}

function SetupGroup({
  title,
  description,
  children
}: {
  title: string
  description?: string
  children: ReactNode
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{title}</CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{children}</div>
      </CardContent>
    </Card>
  )
}

export default async function CorridaPage() {
  const user = await getCurrentUser()
  if (!user) redirect('/login')

  const rows = await db
    .select({ setup: raceSetups, trackName: tracks.name })
    .from(raceSetups)
    .leftJoin(tracks, eq(raceSetups.track_id, tracks.id))
    .where(eq(raceSetups.user_id, user.id))
    .orderBy(desc(raceSetups.season), desc(raceSetups.race_number))
    .limit(1)

  const row = rows[0]
  const setup = row?.setup

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Corrida</h1>
        <p className="text-sm text-muted-foreground">
          {setup
            ? `Setup real configurado no GPRO — Temporada ${setup.season}, corrida ${
                setup.race_number
              }${row?.trackName ? ` • ${row.trackName}` : ''}.`
            : 'O setup real da sua próxima corrida, sincronizado da API do GPRO.'}
        </p>
      </div>

      {!setup ? (
        <Card>
          <CardContent className="space-y-3 pt-6 text-sm text-muted-foreground">
            <p>
              Nenhum setup sincronizado ainda. Conecte sua conta do GPRO e sincronize para
              importar o setup real da corrida (asas, combustível, paradas, pneus e riscos).
            </p>
            <Link href="/dashboard" className={buttonVariants()}>
              Ir para o Dashboard
            </Link>
          </CardContent>
        </Card>
      ) : (
        <>
          <SetupGroup
            title="Setup do carro"
            description="Ajustes de asa e componentes."
          >
            <Field label="Asa dianteira" value={setup.set_fw_wing} />
            <Field label="Asa traseira" value={setup.set_rw_wing} />
            <Field label="Motor" value={setup.set_engine} />
            <Field label="Freios" value={setup.set_brakes} />
            <Field label="Câmbio" value={setup.set_gear} />
            <Field label="Suspensão" value={setup.set_susp} />
          </SetupGroup>

          <SetupGroup
            title="Combustível e paradas"
            description="Combustível inicial e paradas de abastecimento."
          >
            <Field label="Combustível inicial" value={setup.start_fuel} />
            <Field label="Parada 1" value={setup.fuel_stop_1} />
            <Field label="Parada 2" value={setup.fuel_stop_2} />
            <Field label="Parada 3" value={setup.fuel_stop_3} />
            <Field label="Parada 4" value={setup.fuel_stop_4} />
            <Field label="Parada 5" value={setup.fuel_stop_5} />
          </SetupGroup>

          <SetupGroup title="Pneus">
            <Field label="Pneus iniciais" value={setup.start_tyres} />
            <Field label="Pneus secos" value={setup.dry_tyres} />
            <Field label="Escolha pneu seco" value={setup.dry_tyre_choice} />
            <Field label="Pneus de chuva" value={setup.wet_tyres} />
          </SetupGroup>

          <SetupGroup
            title="Riscos"
            description="Configuração de riscos na corrida."
          >
            <Field label="Ultrapassagem" value={setup.risk_overtake} />
            <Field label="Bloqueio" value={setup.risk_block} />
            <Field label="Limpar pista (seco)" value={setup.risk_clear_dry} />
            <Field label="Limpar pista (chuva)" value={setup.risk_clear_wet} />
            <Field label="Problema técnico" value={setup.risk_tech_prob} />
            <Field label="Risco inicial" value={setup.start_risk} />
          </SetupGroup>

          <SetupGroup title="Boosts">
            <Field label="Boost volta 1" value={setup.boost_lap_1} />
            <Field label="Boost volta 2" value={setup.boost_lap_2} />
            <Field label="Boost volta 3" value={setup.boost_lap_3} />
          </SetupGroup>

          <SetupGroup title="Ajustes extras">
            <Field label="Energia do piloto" value={setup.dri_energy} />
            <Field label="Deixar companheiro passar" value={setup.team_mate_to_let} />
            <Field label="Pit por problema técnico" value={setup.pit_on_tech_prob} />
            <Field label="Esperar pit (chuva, início)" value={setup.wait_pit_start_rain} />
            <Field label="Esperar pit (chuva, fim)" value={setup.wait_pit_stop_rain} />
          </SetupGroup>
        </>
      )}
    </div>
  )
}