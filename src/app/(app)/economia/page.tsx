import { redirect } from 'next/navigation'
import Link from 'next/link'
import { WalletIcon, TrendingUpIcon, TrendingDownIcon, PiggyBankIcon } from 'lucide-react'
import { getCurrentUser } from '@/lib/auth'
import { getCachedGproPayload } from '@/lib/services/gpro-connection'
import type { GproEconomyHistoryResponse, GproEconomyHistoryRow } from '@/lib/gpro/api'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { buttonVariants } from '@/components/ui/button'
import { CardIcon } from '@/components/ui/card-icon'
import { cn, decodeHtmlEntities } from '@/lib/utils'

function fmtMoney(value: unknown): string {
  const n = Number(value)
  if (!Number.isFinite(n)) return '—'
  return `$${Math.round(n).toLocaleString('pt-BR')}`
}

function fmtMoneySigned(value: unknown): string {
  const n = Number(value)
  if (!Number.isFinite(n)) return '—'
  if (n === 0) return '$0'
  const sign = n > 0 ? '+' : '−'
  return `${sign}$${Math.abs(Math.round(n)).toLocaleString('pt-BR')}`
}

type RenderRow =
  | { kind: 'header'; text: string }
  | { kind: 'row'; row: GproEconomyHistoryRow }

function fmtDate(text: string | undefined): string {
  if (!text) return ''
  return decodeHtmlEntities(text)
}

export default async function EconomiaPage() {
  const user = await getCurrentUser()
  if (!user) redirect('/login')

  const ecoCache = await getCachedGproPayload<GproEconomyHistoryResponse>(
    user.id,
    'economy_history'
  ).catch(() => null)

  const data = ecoCache?.payload?.data ?? []
  const lastRow = [...data].reverse().find(r => r.type === 'row')
  const currentBalance = lastRow ? Number(lastRow.balanceAfter ?? NaN) : NaN

  const rows: RenderRow[] = data.map(r =>
    r.type === 'header'
      ? { kind: 'header' as const, text: decodeHtmlEntities(r.desc ?? '') }
      : { kind: 'row' as const, row: r }
  )

  const totalIn = data
    .filter(r => r.type === 'row')
    .reduce((acc, r) => {
      const amount = Number(r.amount ?? 0)
      if (Number.isFinite(amount) && amount > 0) acc.in += amount
      if (Number.isFinite(amount) && amount < 0) acc.out += Math.abs(amount)
      return acc
    }, { in: 0, out: 0 })

  const hasData = rows.length > 0

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold">
            <span className="flex size-10 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
              <PiggyBankIcon className="size-5" />
            </span>
            Economia
          </h1>
          <p className="text-sm text-muted-foreground">
            Histórico de receitas e despesas da sua conta no GPRO.
          </p>
        </div>
        {ecoCache?.fetchedAt && (
          <p className="text-xs text-muted-foreground">
            Atualizado em{' '}
            {new Date(ecoCache.fetchedAt).toLocaleString('pt-BR', {
              timeZone: 'America/Sao_Paulo',
              day: '2-digit',
              month: '2-digit',
              hour: '2-digit',
              minute: '2-digit'
            })}
          </p>
        )}
      </div>

      {!hasData ? (
        <Card>
          <CardContent className="space-y-3 pt-6 text-sm text-muted-foreground">
            <p>
              Nenhum histórico econômico em cache ainda. A sincronização busca o histórico das
              transações automaticamente.
            </p>
            <Link href="/dashboard" className={buttonVariants({ size: 'sm' })}>
              Ir para o Dashboard
            </Link>
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <Card>
              <CardContent className="flex items-center gap-3 pt-6">
                <span className="flex size-10 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                  <WalletIcon className="size-5" />
                </span>
                <div>
                  <p className="text-xs text-muted-foreground">Saldo atual</p>
                  <p className="text-lg font-semibold text-emerald-700 dark:text-emerald-300">
                    {Number.isFinite(currentBalance) ? fmtMoney(currentBalance) : '—'}
                  </p>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="flex items-center gap-3 pt-6">
                <span className="flex size-10 items-center justify-center rounded-lg bg-sky-500/15 text-sky-600 dark:text-sky-400">
                  <TrendingUpIcon className="size-5" />
                </span>
                <div>
                  <p className="text-xs text-muted-foreground">Pagamentos no período</p>
                  <p className="text-lg font-semibold text-sky-700 dark:text-sky-300">
                    {fmtMoney(totalIn.in)}
                  </p>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="flex items-center gap-3 pt-6">
                <span className="flex size-10 items-center justify-center rounded-lg bg-rose-500/15 text-rose-600 dark:text-rose-400">
                  <TrendingDownIcon className="size-5" />
                </span>
                <div>
                  <p className="text-xs text-muted-foreground">Despesas no período</p>
                  <p className="text-lg font-semibold text-rose-700 dark:text-rose-300">
                    {fmtMoney(totalIn.out)}
                  </p>
                </div>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Histórico de transações</CardTitle>
              <CardDescription>
                {data.filter(r => r.type === 'row').length} transação(ões) nas últimas corridas.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-1">
                {rows.map((r, i) =>
                  r.kind === 'header' ? (
                    <div key={`h-${i}`} className="pt-3">
                      <div className="rounded-md bg-gradient-to-r from-emerald-500/10 to-sky-500/10 px-3 py-2 text-sm font-semibold text-emerald-800 dark:text-emerald-200">
                        {r.text}
                      </div>
                    </div>
                  ) : (
                    <div
                      key={`r-${i}`}
                      className="flex flex-wrap items-center justify-between gap-2 border-b last:border-0 px-3 py-2 text-sm"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium">{decodeHtmlEntities(r.row.desc ?? '—')}</p>
                        <p className="text-xs text-muted-foreground">{fmtDate(r.row.datetime)}</p>
                      </div>
                      <span
                        className={cn(
                          'shrink-0 rounded-md px-2 py-0.5 text-xs font-semibold tabular-nums',
                          Number(r.row.amount ?? 0) > 0
                            ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                            : Number(r.row.amount ?? 0) < 0
                              ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                              : 'bg-muted text-muted-foreground'
                        )}
                      >
                        {fmtMoneySigned(r.row.amount)}
                      </span>
                      <span className="hidden w-24 shrink-0 text-right text-xs tabular-nums text-muted-foreground sm:block">
                        {fmtMoney(r.row.balanceAfter)}
                      </span>
                    </div>
                  )
                )}
              </div>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  )
}
