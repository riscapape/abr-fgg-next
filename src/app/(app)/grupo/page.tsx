import { redirect } from 'next/navigation'
import Link from 'next/link'
import { desc, eq } from 'drizzle-orm'
import { TimerIcon, UsersIcon, ClipboardListIcon } from 'lucide-react'
import { db } from '@/db/client'
import { gproConnections, standingsSnapshots, type StandingRow } from '@/db/schema'
import { getCurrentUser } from '@/lib/auth'
import { getCachedGproPayload } from '@/lib/services/gpro-connection'
import type { GproQStandingsResponse, GproQualyStatsResponse } from '@/lib/gpro/api'
import { CardIcon } from '@/components/ui/card-icon'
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

  const [snapshotRows, connectionRows, qStandingsCache, qualyStatsCache] = await Promise.all([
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
      .limit(1),
    getCachedGproPayload<GproQStandingsResponse>(user.id, 'q_standings').catch(() => null),
    getCachedGproPayload<GproQualyStatsResponse>(user.id, 'qualify_stats').catch(() => null)
  ])

  const snapshot = snapshotRows[0]
  const managerId = connectionRows[0]?.manager_id ?? null
  const standings = (snapshot?.entries ?? []).map(toStanding)
  const me = managerId ? standings.find(s => s.IDM === managerId) ?? null : null

  // ——— Classificação de qualy do grupo (SG) ———
  const qStandingsPayload = qStandingsCache?.payload ?? null
  const qStandingsRows = (qStandingsPayload?.managersSG ?? qStandingsPayload?.managers ?? []).map((m, i) => ({
    pos: Number(m.pos) || null,
    name: decodeHtmlEntities(m.name ?? '—'),
    natCode: m.natCode ? String(m.natCode).toUpperCase() : '',
    IDM: m.IDM != null ? String(m.IDM) : null,
    lapTime: m.lapTime ?? null,
    gap: m.gap ?? null,
    newQualifier: Number(m.newQualifier ?? 0) > 0,
    idx: i
  }))
  const meQ = managerId ? qStandingsRows.find(r => r.IDM === managerId) ?? null : null

  const qualyStats = qualyStatsCache?.payload ?? null
  const qualyStatsRows = qualyStats?.data ?? []
  const classesOrder = ['Elite', 'Master', 'Pro', 'Amateur', 'Rookie']
  const totalsByClass = new Map<string, { total: number | null; qualified: number | null }>()
  for (const row of qualyStatsRows) {
    const cls = row.classN ?? ''
    if (!cls) continue
    const cur = totalsByClass.get(cls) ?? { total: null, qualified: null }
    cur.qualified = (cur.qualified ?? 0) + Number(row.qualified ?? 0)
    totalsByClass.set(cls, cur)
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Grupo</h1>
        <p className="text-sm text-muted-foreground">
          {snapshot
            ? `Classificação — ${snapshot.group_name} • Temporada ${snapshot.season}.`
            : 'A classificação do seu grupo, atualizada da API do GPRO.'}
        </p>
      </div>

      {!snapshot || standings.length === 0 ? (
        <Card>
          <CardContent className="space-y-3 pt-6 text-sm text-muted-foreground">
            <p>
              Nenhuma classificação atualizada ainda. Conecte sua conta e atualize para ver a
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

          {/* ——— Qualy: Grid do grupo (SG) ——— */}
          <Card>
            <CardHeader className="flex-row items-start gap-3">
              <CardIcon icon={TimerIcon} chip="bg-violet-500/15 text-violet-600 dark:text-violet-400" />
              <div>
                <CardTitle className="text-base">Qualy — Grid do grupo</CardTitle>
                <CardDescription>
                  {qStandingsPayload?.group
                    ? `${qStandingsPayload.group}${qStandingsRows.length ? ` • ${qStandingsRows.length} manager(s) classificados` : ''}`
                    : 'Grid de largada do grupo.'}
                  {qStandingsCache?.fetchedAt && (
                    <span className="block text-[11px] text-muted-foreground">
                      Cache lido em {new Date(qStandingsCache.fetchedAt).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}
                    </span>
                  )}
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              {qStandingsRows.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Nenhum grid de qualy em cache ainda. A sincronização busca o grid do grupo
                  automaticamente.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b text-left text-xs text-muted-foreground">
                        <th className="py-2 pr-3 font-medium">Pos</th>
                        <th className="py-2 pr-3 font-medium">Manager</th>
                        <th className="py-2 pr-3 font-medium">País</th>
                        <th className="py-2 pr-3 font-medium">Volta</th>
                        <th className="py-2 pr-3 font-medium">Gap</th>
                      </tr>
                    </thead>
                    <tbody>
                      {qStandingsRows.map(r => {
                        const isMe = managerId != null && r.IDM === managerId
                        return (
                          <tr
                            key={`${r.IDM ?? r.idx}`}
                            className={cn('border-b last:border-0', isMe && 'bg-violet-500/10 font-medium')}
                          >
                            <td className="py-2 pr-3">{r.pos ?? '—'}</td>
                            <td className="py-2 pr-3">
                              {r.name}
                              {isMe && <Badge className="ml-2 text-[10px]">você</Badge>}
                              {r.newQualifier && (
                                <Badge variant="outline" className="ml-2 border-emerald-500/40 bg-emerald-500/10 text-[10px] text-emerald-600 dark:text-emerald-400">
                                  novo
                                </Badge>
                              )}
                            </td>
                            <td className="py-2 pr-3 text-muted-foreground">{r.natCode || '—'}</td>
                            <td className="py-2 pr-3 tabular-nums">{r.lapTime ?? '—'}</td>
                            <td className="py-2 pr-3 tabular-nums text-muted-foreground">{r.gap ?? '—'}</td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>

          {/* ——— Qualy: Estatísticas do grupo (pyramid) ——— */}
          {qualyStats && (
            <Card>
              <CardHeader className="flex-row items-start gap-3">
                <CardIcon icon={UsersIcon} chip="bg-emerald-500/15 text-emerald-600 dark:text-emerald-400" />
                <div>
                  <CardTitle className="text-base">Visão do classificatório</CardTitle>
                  <CardDescription>
                    {qualyStats.totalManagers != null
                      ? `${qualyStats.totalManagers} manager(s) no grupo`
                      : 'Quantidade de classificados por classe.'}
                  </CardDescription>
                </div>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
                  {classesOrder.map(cls => {
                    const total = qualyStats[`total${cls}` as keyof typeof qualyStats]
                    const q1 = qualyStats[`qualifiedQ1${cls}` as keyof typeof qualyStats] ?? 0
                    const q2 = qualyStats[`qualifiedQ2${cls}` as keyof typeof qualyStats] ?? 0
                    const tot = Number(total ?? 0)
                    const q1Total = Number(q1 ?? 0)
                    const q2Total = Number(q2 ?? 0)
                    return (
                      <div key={cls} className="rounded-md border p-3 text-center">
                        <p className="text-xs font-medium text-muted-foreground">{cls}</p>
                        <p className="mt-1 text-lg font-semibold">{tot > 0 ? tot : '—'}</p>
                        <p className="mt-1 text-[11px] text-muted-foreground">
                          Q1 <span className="font-semibold text-sky-600 dark:text-sky-400">{q1Total}</span>
                          {' · '}Q2 <span className="font-semibold text-emerald-600 dark:text-emerald-400">{q2Total}</span>
                        </p>
                      </div>
                    )
                  })}
                </div>
                <p className="mt-3 text-xs text-muted-foreground">
                  Total Q1 <span className="font-semibold text-sky-600 dark:text-sky-400">{qualyStats.qualifiedQ1Total ?? '—'}</span>
                  {' · '}Total Q2 <span className="font-semibold text-emerald-600 dark:text-emerald-400">{qualyStats.qualifiedQ2Total ?? '—'}</span>
                </p>
              </CardContent>
            </Card>
          )}
        </>
      )}
    </div>
  )
}