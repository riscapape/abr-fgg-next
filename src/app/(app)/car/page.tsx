import { redirect } from 'next/navigation'
import { eq } from 'drizzle-orm'
import { db } from '@/db/client'
import { cars, raceData } from '@/db/schema'
import { getCurrentUser } from '@/lib/auth'
import { CAR_PARTS } from '@/lib/gpro/constants'
import { getCachedGproPayload } from '@/lib/services/gpro-connection'
import type { GproCarResponse } from '@/lib/gpro/api'
import { SyncNowButton } from '@/components/gpro/sync-now-button'
import { Badge } from '@/components/ui/badge'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '@/components/ui/card'
import { cn } from '@/lib/utils'

function toNum(value: unknown): number | null {
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  })
}

function wearClass(wear: number): string {
  if (wear >= 70) return 'text-red-600'
  if (wear >= 40) return 'text-amber-600'
  return 'text-green-600'
}

function wearBarClass(wear: number): string {
  if (wear >= 70) return 'bg-red-500'
  if (wear >= 40) return 'bg-amber-500'
  return 'bg-green-500'
}

export default async function CarPage() {
  const user = await getCurrentUser()
  if (!user) redirect('/login')

  const [carRows, raceRows, cachedCar] = await Promise.all([
    db.select().from(cars).where(eq(cars.user_id, user.id)).limit(1),
    db
      .select({
        pha_p: raceData.pha_p,
        pha_h: raceData.pha_h,
        pha_a: raceData.pha_a
      })
      .from(raceData)
      .where(eq(raceData.user_id, user.id))
      .limit(1),
    getCachedGproPayload<GproCarResponse>(user.id, 'car').catch(() => null)
  ])

  const car = carRows[0] ?? null
  const raceRow = raceRows[0] ?? null
  const payload = cachedCar?.payload ?? null
  const carRecord = car ? (car as unknown as Record<string, unknown>) : null

  const parts = CAR_PARTS.map(part => ({
    label: part.label,
    level: toNum(carRecord?.[`${part.key}_lvl`]),
    wear: toNum(carRecord?.[`${part.key}_wear`])
  }))

  const levels = parts.map(part => part.level).filter((v): v is number => v !== null)
  const wears = parts.map(part => part.wear).filter((v): v is number => v !== null)
  const avgLevel = levels.length
    ? (levels.reduce((a, b) => a + b, 0) / levels.length).toFixed(1)
    : null
  const avgWear = wears.length
    ? (wears.reduce((a, b) => a + b, 0) / wears.length).toFixed(1)
    : null
  const worst = parts
    .filter(part => part.wear !== null)
    .sort((a, b) => (b.wear ?? 0) - (a.wear ?? 0))[0]

  const pha = {
    p: raceRow?.pha_p ?? toNum(payload?.carPower),
    h: raceRow?.pha_h ?? toNum(payload?.carHandl),
    a: raceRow?.pha_a ?? toNum(payload?.carAccel)
  }

  const points = [
    { label: 'Teste', p: toNum(payload?.testPowerPoints), h: toNum(payload?.testHandlPoints), a: toNum(payload?.testAccelPoints) },
    { label: 'P&D', p: toNum(payload?.RDPowerPoints), h: toNum(payload?.RDHandlPoints), a: toNum(payload?.RDAccelPoints) },
    { label: 'Engenharia', p: toNum(payload?.engPowerPoints), h: toNum(payload?.engHandlPoints), a: toNum(payload?.engAccelPoints) }
  ]

  const hasData = parts.some(part => part.level !== null || part.wear !== null)

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Carro</h1>
          <p className="text-sm text-muted-foreground">
            Níveis, desgaste e PHA vindos da API oficial do GPRO.
            {car?.updated_at ? ` Atualizado em ${formatDateTime(car.updated_at)}.` : ''}
          </p>
        </div>
        <SyncNowButton />
      </div>

      {!hasData ? (
        <Card>
          <CardHeader>
            <CardTitle>Nenhum dado do carro</CardTitle>
            <CardDescription>
              Conecte sua conta e sincronize para importar níveis, desgaste e PHA.
            </CardDescription>
          </CardHeader>
        </Card>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">Nível médio</p>
                <p className="text-2xl font-semibold">{avgLevel ?? '—'}</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">Desgaste médio</p>
                <p className="text-2xl font-semibold">
                  {avgWear != null ? `${avgWear}%` : '—'}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">PHA (P / H / A)</p>
                <p className="text-2xl font-semibold">
                  {pha.p ?? '—'} / {pha.h ?? '—'} / {pha.a ?? '—'}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">Peça mais desgastada</p>
                <p className="text-2xl font-semibold">
                  {worst ? `${worst.label} (${worst.wear}%)` : '—'}
                </p>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Peças</CardTitle>
              <CardDescription>
                Nível (1–9) e desgaste (%) de cada componente.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {parts.map(part => (
                  <div key={part.label} className="grid gap-1 sm:grid-cols-[10rem_1fr_4rem]">
                    <span className="text-sm font-medium">{part.label}</span>
                    <div className="flex items-center gap-3">
                      <Badge variant="outline">Nível {part.level ?? '—'}</Badge>
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                        <div
                          className={cn(
                            'h-full rounded-full transition-all',
                            wearBarClass(part.wear ?? 0)
                          )}
                          style={{ width: `${Math.min(100, Math.max(0, part.wear ?? 0))}%` }}
                        />
                      </div>
                    </div>
                    <span
                      className={cn(
                        'text-right text-sm font-semibold tabular-nums',
                        wearClass(part.wear ?? 0)
                      )}
                    >
                      {part.wear != null ? `${part.wear.toFixed(0)}%` : '—'}
                    </span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Pontos de característica</CardTitle>
              <CardDescription>
                Pontos de teste, P&amp;D e engenharia aplicados ao carro.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs text-muted-foreground">
                      <th className="py-1 pr-3 font-medium">Origem</th>
                      <th className="py-1 pr-3 text-right font-medium">Potência</th>
                      <th className="py-1 pr-3 text-right font-medium">Dirigibilidade</th>
                      <th className="py-1 text-right font-medium">Aceleração</th>
                    </tr>
                  </thead>
                  <tbody>
                    {points.map(row => (
                      <tr key={row.label} className="border-t">
                        <td className="py-1.5 pr-3">{row.label}</td>
                        <td className="py-1.5 pr-3 text-right tabular-nums">{row.p ?? '—'}</td>
                        <td className="py-1.5 pr-3 text-right tabular-nums">{row.h ?? '—'}</td>
                        <td className="py-1.5 text-right tabular-nums">{row.a ?? '—'}</td>
                      </tr>
                    ))}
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
