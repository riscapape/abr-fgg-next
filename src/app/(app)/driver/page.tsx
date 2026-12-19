import { redirect } from 'next/navigation'
import { eq } from 'drizzle-orm'
import { db } from '@/db/client'
import { drivers, technicalDirectors } from '@/db/schema'
import { getCurrentUser } from '@/lib/auth'
import { DRIVER_ATTRIBUTES, TD_ATTRIBUTES } from '@/lib/gpro/constants'
import { calculateOA } from '@/lib/gpro/formulas'
import { mapDriver } from '@/lib/gpro/mappers'
import { getCachedGproPayload } from '@/lib/services/gpro-connection'
import type { GproDriverResponse } from '@/lib/gpro/api'
import { SyncNowButton } from '@/components/gpro/sync-now-button'
import { Badge } from '@/components/ui/badge'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '@/components/ui/card'
import { Money } from '@/components/ui/compact'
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

function attrBarClass(pct: number): string {
  if (pct >= 80) return 'bg-green-500'
  if (pct >= 50) return 'bg-amber-500'
  return 'bg-red-400'
}

export default async function DriverPage() {
  const user = await getCurrentUser()
  if (!user) redirect('/login')

  const [driverRows, tdRows, cachedDriver] = await Promise.all([
    db.select().from(drivers).where(eq(drivers.user_id, user.id)).limit(1),
    db.select().from(technicalDirectors).where(eq(technicalDirectors.user_id, user.id)).limit(1),
    getCachedGproPayload<GproDriverResponse>(user.id, 'driver').catch(() => null)
  ])

  const driver = driverRows[0] ?? null
  const tdRow = tdRows[0] ?? null
  const payload = cachedDriver?.payload ?? null

  const fullName = [driver?.first_name, driver?.last_name].filter(Boolean).join(' ')
  const tdFullName = tdRow
    ? [tdRow.first_name, tdRow.last_name].filter(Boolean).join(' ')
    : ''
  const oa = driver
    ? Math.floor(calculateOA(mapDriver(driver as unknown as Record<string, unknown>)))
    : null
  const energy = toNum(payload?.energy)
  const salary = toNum(payload?.salary)
  const racesLeft = toNum(payload?.racesLeft)

  const attributes = DRIVER_ATTRIBUTES.map(attr => {
    const value = toNum(driver?.[attr.key])
    const pct = value === null ? null : Math.min(100, (value / attr.max) * 100)
    return { ...attr, value, pct }
  })

  const tdAttributes = tdRow
    ? TD_ATTRIBUTES.map(attr => {
        const value = toNum(tdRow[attr.key])
        const pct = value === null ? null : Math.min(100, (value / attr.max) * 100)
        return { ...attr, value, pct }
      })
    : []

  const hasData = Boolean(driver)

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Piloto</h1>
          <p className="text-sm text-muted-foreground">
            Atributos do seu piloto, direto da API oficial do GPRO.
            {driver?.updated_at ? ` Atualizado em ${formatDateTime(driver.updated_at)}.` : ''}
          </p>
        </div>
        <SyncNowButton />
      </div>

      {!hasData ? (
        <Card>
          <CardHeader>
            <CardTitle>Nenhum piloto importado</CardTitle>
            <CardDescription>
              Conecte sua conta e atualize para carregar os atributos do seu piloto.
            </CardDescription>
          </CardHeader>
        </Card>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">Total (OA)</p>
                <p className="text-3xl font-semibold">{oa ?? '—'}</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">Piloto</p>
                <p className="text-lg font-semibold">{fullName || '—'}</p>
                <p className="text-xs text-muted-foreground">
                  {payload?.natName || driver?.country || '—'}
                  {driver?.age != null ? ` • ${driver.age} anos` : ''}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">Energia</p>
                <p className="text-lg font-semibold">
                  {energy != null ? `${energy}%` : '—'}
                </p>
                {energy != null && (
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted">
                    <div
                      className={cn(
                        'h-full rounded-full',
                        energy >= 60
                          ? 'bg-green-500'
                          : energy >= 30
                            ? 'bg-amber-500'
                            : 'bg-red-500'
                      )}
                      style={{ width: `${Math.min(100, Math.max(0, energy))}%` }}
                    />
                  </div>
                )}
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">Contrato</p>
                <p className="text-lg font-semibold">
                  {salary != null ? <Money value={salary} /> : '—'}
                </p>
                <p className="text-xs text-muted-foreground">
                  {racesLeft != null ? `${racesLeft} corridas restantes` : '—'}
                </p>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Atributos</CardTitle>
              <CardDescription>
                Peso {driver?.weight_kg != null ? `${driver.weight_kg} kg` : '—'} •
                Idade {driver?.age ?? '—'}
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-2">
              {attributes.map(attr => (
                <div key={attr.key} className="space-y-1">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground">{attr.label}</span>
                    <Badge variant="outline" className="tabular-nums">
                      {attr.value ?? '—'}
                    </Badge>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-muted">
                    <div
                      className={cn('h-full rounded-full', attrBarClass(attr.pct ?? 0))}
                      style={{ width: `${attr.pct ?? 0}%` }}
                    />
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          {tdRow && (
            <Card>
              <CardHeader>
                <CardTitle>Diretor Técnico</CardTitle>
                <CardDescription>
                  {tdFullName || '—'}
                  {tdRow.age != null ? ` • ${tdRow.age} anos` : ''}
                  {tdRow.country ? ` • ${tdRow.country}` : ''}
                  {tdRow.races_left != null
                    ? ` • ${tdRow.races_left} corridas restantes`
                    : ''}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  {tdAttributes.map(attr => (
                    <div key={attr.key} className="space-y-1">
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-muted-foreground">{attr.label}</span>
                        <Badge variant="outline" className="tabular-nums">
                          {attr.value ?? '—'}
                        </Badge>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-muted">
                        <div
                          className={cn('h-full rounded-full', attrBarClass(attr.pct ?? 0))}
                          style={{ width: `${attr.pct ?? 0}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
                <p className="text-xs text-muted-foreground">
                  P&amp;D (mecânica/eletrônica/aero) e experiência definem o ZS por peça
                  usado no refino de treinos (Qualys).
                </p>
              </CardContent>
            </Card>
          )}
        </>
      )}
    </div>
  )
}
