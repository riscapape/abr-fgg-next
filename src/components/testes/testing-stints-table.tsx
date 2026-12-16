import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { CAR_PARTS } from '@/lib/gpro/constants'
import type { TestingStintRow } from '@/lib/gpro/api-mappers'
import { cn } from '@/lib/utils'

function wearClass(wear: number): string {
  if (wear >= 70) return 'text-red-600 font-semibold'
  if (wear >= 40) return 'text-amber-600'
  return 'text-foreground'
}

/**
 * Seção "Testes realizados" da página Testes: tabela dos stints importados da
 * API (stintsDone) + desgaste atual das peças do carro. Componente de exibição
 * (server component) — recebe dados já mapeados.
 */
export function TestingStintsTable({
  stints,
  car,
  temp,
  weather,
  fetchedAt
}: {
  stints: TestingStintRow[]
  car: Record<string, unknown> | null
  temp: number | null
  weather: string | null
  fetchedAt: string | null
}) {
  const hasStints = stints.length > 0

  return (
    <div className="space-y-6">
      {/* ===== Clima do teste ===== */}
      <div className="flex flex-wrap items-center gap-3 rounded-md border bg-muted/30 px-4 py-3 text-sm">
        <span className="font-medium">Condições do teste:</span>
        <span>{temp != null ? `${temp}°C` : '—'}</span>
        <span className="text-muted-foreground">•</span>
        <span>{weather === 'chuva' ? 'Chuva' : weather === 'seco' ? 'Seco' : (weather ?? '—')}</span>
        {fetchedAt && (
          <span className="text-xs text-muted-foreground">
            (lido em {new Date(fetchedAt).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })})
          </span>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* ===== Stints de teste ===== */}
        <Card className="lg:col-span-2">
          <CardHeader className="p-4 pb-2">
            <CardTitle className="text-base">Stints de teste</CardTitle>
          </CardHeader>
          <CardContent className="p-4 pt-0">
            {!hasStints ? (
              <p className="text-sm text-muted-foreground">
                Nenhum stint de teste registrado. Faça testes no GPRO e clique em
                “Sincronizar agora” para importá-los.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs sm:text-sm">
                  <thead>
                    <tr className="border-b bg-muted/50">
                      <th className="px-2 py-1 text-left">#</th>
                      <th className="px-2 py-1 text-center">Voltas</th>
                      <th className="px-2 py-1 text-center">Melhor volta</th>
                      <th className="px-2 py-1 text-center">Média</th>
                      <th className="px-2 py-1 text-center">Pneu</th>
                      <th className="px-2 py-1 text-center">Asa D</th>
                      <th className="px-2 py-1 text-center">Asa T</th>
                      <th className="px-2 py-1 text-center">Motor</th>
                      <th className="px-2 py-1 text-center">Freios</th>
                      <th className="px-2 py-1 text-center">Câmbio</th>
                      <th className="px-2 py-1 text-center">Susp</th>
                      <th className="px-2 py-1 text-center">Comb.</th>
                      <th className="px-2 py-1 text-left">Feedback</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stints.map(s => (
                      <tr key={s.idx} className="border-b last:border-0">
                        <td className="px-2 py-1 font-medium">{s.idx}</td>
                        <td className="px-2 py-1 text-center">{s.lapsDone || '—'}</td>
                        <td className="px-2 py-1 text-center">{s.bestLapTime || '—'}</td>
                        <td className="px-2 py-1 text-center">{s.meanLapTime || '—'}</td>
                        <td className="px-2 py-1 text-center">{s.tyre || '—'}</td>
                        <td className="px-2 py-1 text-center">{s.fw ?? '—'}</td>
                        <td className="px-2 py-1 text-center">{s.rw ?? '—'}</td>
                        <td className="px-2 py-1 text-center">{s.engine ?? '—'}</td>
                        <td className="px-2 py-1 text-center">{s.brakes ?? '—'}</td>
                        <td className="px-2 py-1 text-center">{s.gear ?? '—'}</td>
                        <td className="px-2 py-1 text-center">{s.susp ?? '—'}</td>
                        <td className="px-2 py-1 text-center">{s.fuel || '—'}</td>
                        <td className="px-2 py-1 text-left text-muted-foreground">
                          {s.feedback.length > 0 ? s.feedback.join(' / ') : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        {/* ===== Desgaste das peças ===== */}
        <Card>
          <CardHeader className="p-4 pb-2">
            <CardTitle className="text-base">Desgaste das peças</CardTitle>
          </CardHeader>
          <CardContent className="p-4 pt-0">
            <table className="w-full text-xs sm:text-sm">
              <thead>
                <tr className="border-b bg-muted/50">
                  <th className="px-2 py-1 text-left">Peça</th>
                  <th className="px-2 py-1 text-center">Nível</th>
                  <th className="px-2 py-1 text-center">Desgaste</th>
                </tr>
              </thead>
              <tbody>
                {CAR_PARTS.map(part => {
                  const lvl = Number(car?.[`${part.key}_lvl`] ?? 0)
                  const wear = Number(car?.[`${part.key}_wear`] ?? 0)
                  return (
                    <tr key={part.key} className="border-b last:border-0">
                      <td className="px-2 py-1">{part.label}</td>
                      <td className="px-2 py-1 text-center">{lvl || '—'}</td>
                      <td className={cn('px-2 py-1 text-center', wearClass(wear))}>
                        {wear.toFixed(1)}%
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}