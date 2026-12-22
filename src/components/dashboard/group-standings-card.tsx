import Link from 'next/link'
import { TrophyIcon, MedalIcon } from 'lucide-react'
import { buttonVariants } from '@/components/ui/button'
import { CardIcon } from '@/components/ui/card-icon'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '@/components/ui/card'
import { cn, decodeHtmlEntities } from '@/lib/utils'
import type { StandingRow } from '@/db/schema'

type StandingDisplay = {
  pos: number | null
  name: string
  IDM: string | null
  pts: number | null
}

function toStanding(row: StandingRow): StandingDisplay {
  const pos = Number(row.pos)
  const pts = Number(row.pts)
  return {
    pos: Number.isFinite(pos) ? pos : null,
    name: row.name != null && row.name !== '' ? decodeHtmlEntities(row.name) : '—',
    IDM: row.IDM != null ? String(row.IDM) : null,
    pts: Number.isFinite(pts) ? pts : null
  }
}

const TOP_N = 5

/**
 * Mini classificação do grupo para o dashboard: top N + a sua linha (com
 * reticências se você não estiver no top) e distância para o líder e para o
 * rival à sua frente. Mesma semântica de match por IDM da página /grupo.
 */
export function GroupStandingsCard({
  entries,
  managerId,
  groupName,
  season
}: {
  entries: StandingRow[] | null
  managerId: string | null
  groupName: string | null
  season: number | null
}) {
  if (!entries || entries.length === 0) {
    return (
      <Card>
        <CardHeader className="flex-row items-start gap-3">
          <CardIcon icon={TrophyIcon} chip="bg-amber-500/15 text-amber-600 dark:text-amber-400" />
          <div>
            <CardTitle className="text-base">Classificação do grupo</CardTitle>
          </div>
        </CardHeader>
        <CardContent className="space-y-3 text-sm text-muted-foreground">
          <p>Nenhuma classificação atualizada ainda.</p>
          <Link href="/grupo" className={buttonVariants({ variant: 'outline', size: 'sm' })}>
            Abrir Grupo
          </Link>
        </CardContent>
      </Card>
    )
  }

  const standings = entries.map(toStanding)
  const meIndex = managerId
    ? standings.findIndex(s => s.IDM === managerId)
    : -1
  const me = meIndex >= 0 ? standings[meIndex] : null

  // Linhas visíveis: top N; se "você" está fora, entra a sua linha no fim.
  const visible = standings.slice(0, TOP_N)
  const meOutside = me != null && meIndex >= TOP_N
  const leaderPts = standings[0]?.pts ?? null

  const gapToLeader =
    me != null && leaderPts != null && me.pts != null ? leaderPts - me.pts : null
  const ahead = meIndex > 0 ? standings[meIndex - 1] : null
  const gapToAhead =
    me != null && ahead != null && ahead.pts != null && me.pts != null
      ? ahead.pts - me.pts
      : null

  return (
    <Card>
      <CardHeader className="flex-row items-start gap-3">
        <CardIcon icon={TrophyIcon} chip="bg-amber-500/15 text-amber-600 dark:text-amber-400" />
        <div>
          <CardTitle className="flex items-center gap-2 text-base">
            Classificação do grupo
            {me?.pos === 1 && (
              <MedalIcon className="size-4 text-amber-500" />
            )}
          </CardTitle>
          <CardDescription>
            {season ? `Temporada ${season}` : ''}
            {groupName ? `${season ? ' • ' : ''}${groupName}` : ''}
            {me ? '' : ' (sua posição não identificada)'}
          </CardDescription>
        </div>
      </CardHeader>
      <CardContent className="space-y-1">
        {visible.map((s, i) => {
          const isMe = managerId != null && s.IDM === managerId
          return (
            <div
              key={s.IDM ?? `row-${i}`}
              className={cn(
                'flex items-center justify-between rounded-md border px-3 py-1.5 text-sm',
                isMe && 'border-amber-500/40 bg-amber-500/10 font-medium'
              )}
            >
              <span className="flex min-w-0 items-center gap-2">
                <span className={cn(
                  'w-5 shrink-0 rounded px-1 py-0.5 text-center text-[10px] font-bold',
                  s.pos === 1 ? 'bg-amber-500 text-white'
                    : s.pos === 2 ? 'bg-slate-400 text-white'
                      : s.pos === 3 ? 'bg-orange-700 text-white'
                        : 'bg-muted text-muted-foreground'
                )}>
                  {s.pos ?? '—'}
                </span>
                <span className="truncate">{s.name}</span>
              </span>
              <span className="shrink-0 tabular-nums">{s.pts ?? '—'}</span>
            </div>
          )
        })}

        {meOutside && (
          <>
            <p className="px-1 text-xs text-muted-foreground">…</p>
            <div className="flex items-center justify-between rounded-md border border-primary bg-primary/5 px-3 py-1.5 text-sm font-medium">
              <span className="flex min-w-0 items-center gap-2">
                <span className="w-5 shrink-0 text-xs text-muted-foreground">
                  {me?.pos ?? '—'}
                </span>
                <span className="truncate">{me?.name}</span>
              </span>
              <span className="shrink-0 tabular-nums">{me?.pts ?? '—'}</span>
            </div>
          </>
        )}

        {me && (
          <p className="pt-1 text-xs text-muted-foreground">
            {gapToLeader != null && gapToLeader > 0
              ? `${gapToLeader} pt(s) do líder`
              : 'Líder da classificação'}
            {gapToAhead != null && gapToAhead > 0 && (
              <> • {gapToAhead} pt(s) à frente {ahead?.name}</>
            )}
          </p>
        )}

        <div className="pt-2">
          <Link href="/grupo" className={buttonVariants({ variant: 'outline', size: 'sm' })}>
            Ver classificação completa
          </Link>
        </div>
      </CardContent>
    </Card>
  )
}