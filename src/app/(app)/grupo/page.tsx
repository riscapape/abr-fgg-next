import { redirect } from 'next/navigation'
import Link from 'next/link'
import { desc, eq } from 'drizzle-orm'
import { db } from '@/db/client'
import { gproConnections, standingsSnapshots, type StandingRow } from '@/db/schema'
import { getCurrentUser } from '@/lib/auth'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '@/components/ui/card'
import { buttonVariants } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { cn, decodeHtmlEntities } from '@/lib/utils'

type StandingDisplay = {
  pos: number | null
  name: string
  natCode: string
  IDM: string | null
  pts: number | null
}

function toStanding(row: StandingRow): StandingDisplay {
  const pos = Number(row.pos)
  const pts = Number(row.pts)
  return {
    pos: Number.isFinite(pos) ? pos : null,
    name: row.name != null && row.name !== '' ? decodeHtmlEntities(row.name) : '—',
    natCode: row.natCode != null ? String(row.natCode).toUpperCase() : '',
    IDM: row.IDM != null ? String(row.IDM) : null,
    pts: Number.isFinite(pts) ? pts : null
  }
}

function Stat({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-md border p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-sm font-medium">{value}</p>
    </div>
  )
}

export default async function GrupoPage() {
  const user = await getCurrentUser()
  if (!user) redirect('/login')

  const [snapshotRows, connectionRows] = await Promise.all([
    db
      .select()
      .from(standingsSnapshots)
      .where(eq(standingsSnapshots.user_id, user.id))
      .orderBy(desc(standingsSnapshots.season), desc(standingsSnapshots.collected_at))
      .limit(1),
    db
      .select({ manager_id: gproConnections.gpro_manager_id })
      .from(gproConnections)
      .where(eq(gproConnections.user_id, user.id))
      .limit(1)
  ])

  const snapshot = snapshotRows[0]
  const managerId = connectionRows[0]?.manager_id ?? null
  const standings = (snapshot?.entries ?? []).map(toStanding)
  const me = managerId ? standings.find(s => s.IDM === managerId) ?? null : null

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Grupo</h1>
        <p className="text-sm text-muted-foreground">
          {snapshot
            ? `Classificação — ${snapshot.group_name} • Temporada ${snapshot.season}.`
            : 'A classificação do seu grupo, sincronizada da API do GPRO.'}
        </p>
      </div>

      {!snapshot || standings.length === 0 ? (
        <Card>
          <CardContent className="space-y-3 pt-6 text-sm text-muted-foreground">
            <p>
              Nenhuma classificação sincronizada ainda. Conecte sua conta e sincronize para ver a
              classificação do seu grupo e a sua posição.
            </p>
            <Link href="/dashboard" className={buttonVariants({ size: 'sm' })}>
              Ir para o Dashboard
            </Link>
          </CardContent>
        </Card>
      ) : (
        <>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Sua posição</CardTitle>
              <CardDescription>
                {me
                  ? 'Sua colocação atual na classificação do grupo.'
                  : 'Não localizamos sua posição nesta classificação (confira a conta conectada).'}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                <Stat label="Posição" value={me?.pos ?? '—'} />
                <Stat label="Pontos" value={me?.pts ?? '—'} />
                <Stat label="Manager" value={me?.name ?? '—'} />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Classificação do grupo</CardTitle>
              <CardDescription>
                {standings.length} manager(s). Sua linha está destacada.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-left text-xs text-muted-foreground">
                      <th className="py-2 pr-3 font-medium">Pos</th>
                      <th className="py-2 pr-3 font-medium">Manager</th>
                      <th className="py-2 pr-3 font-medium">País</th>
                      <th className="py-2 font-medium">Pontos</th>
                    </tr>
                  </thead>
                  <tbody>
                    {standings.map((s, i) => {
                      const isMe = managerId != null && s.IDM === managerId
                      return (
                        <tr
                          key={s.IDM ?? `row-${i}`}
                          className={cn(
                            'border-b last:border-0',
                            isMe && 'bg-primary/5 font-medium'
                          )}
                        >
                          <td className="py-2 pr-3">{s.pos ?? '—'}</td>
                          <td className="py-2 pr-3">
                            {s.name}
                            {isMe && <Badge className="ml-2 text-[10px]">você</Badge>}
                          </td>
                          <td className="py-2 pr-3 text-muted-foreground">{s.natCode || '—'}</td>
                          <td className="py-2">{s.pts ?? '—'}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  )
}