import { redirect } from 'next/navigation'
import { asc, desc, eq } from 'drizzle-orm'
import { db } from '@/db/client'
import { seasonRaces, seasons, tracks } from '@/db/schema'
import { getCurrentUser } from '@/lib/auth'
import { SeasonForm } from '@/components/admin/season-form'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@/components/ui/table'
import { Badge } from '@/components/ui/badge'

export default async function AdminSeasonsPage() {
  const user = await getCurrentUser()
  if (!user) redirect('/login')
  if (user.role !== 'owner') redirect('/dashboard')

  const [trackRows, seasonRows] = await Promise.all([
    db.select({ id: tracks.id, name: tracks.name }).from(tracks).orderBy(asc(tracks.name)),
    db
      .select({
        id: seasons.id,
        number: seasons.number,
        name: seasons.name,
        start_date: seasons.start_date,
        end_date: seasons.end_date,
        is_active: seasons.is_active,
        test_track_id: seasons.test_track_id
      })
      .from(seasons)
      .orderBy(desc(seasons.number))
  ])

  const active = seasonRows.find(season => season.is_active)
  let defaultRaces: string[] = []
  let defaultTestTrack = ''

  if (active) {
    defaultTestTrack = active.test_track_id ?? ''
    const raceRows = await db
      .select({ track_id: seasonRaces.track_id, race_number: seasonRaces.race_number })
      .from(seasonRaces)
      .where(eq(seasonRaces.season_id, active.id))
      .orderBy(asc(seasonRaces.race_number))
    defaultRaces = raceRows.map(row => row.track_id ?? '')
  }

  const nextNumber = (seasonRows[0]?.number ?? 112) + 1

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Temporadas</h1>
        <p className="text-sm text-muted-foreground">
          Crie novas temporadas com 17 corridas, pista de testes e datas
          calculadas automaticamente.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <SeasonForm
            tracks={trackRows}
            defaultRaces={defaultRaces}
            defaultTestTrack={defaultTestTrack}
            nextNumber={nextNumber}
          />
        </div>

        <div>
          <Card>
            <CardHeader>
              <CardTitle>Temporadas existentes</CardTitle>
              <CardDescription>Histórico de temporadas do sistema.</CardDescription>
            </CardHeader>
            <CardContent>
              {seasonRows.length === 0 ? (
                <p className="py-4 text-center text-sm text-muted-foreground">
                  Nenhuma temporada cadastrada.
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Nº</TableHead>
                      <TableHead>Início</TableHead>
                      <TableHead>Fim</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {seasonRows.map(season => (
                      <TableRow key={season.id}>
                        <TableCell className="font-medium">{season.number}</TableCell>
                        <TableCell className="text-sm">
                          {season.start_date
                            ? new Date(`${season.start_date}T00:00:00`).toLocaleDateString('pt-BR')
                            : '—'}
                        </TableCell>
                        <TableCell className="text-sm">
                          {season.end_date
                            ? new Date(`${season.end_date}T00:00:00`).toLocaleDateString('pt-BR')
                            : '—'}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className={
                              season.is_active
                                ? 'border-green-500 text-green-600'
                                : 'border-muted-foreground text-muted-foreground'
                            }
                          >
                            {season.is_active ? 'Ativa' : 'Inativa'}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
