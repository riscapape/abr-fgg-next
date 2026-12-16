'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Money } from '@/components/ui/compact'
import { toast } from 'sonner'
import { queryMarketAction, refreshMarket } from '@/lib/actions/market'
import type { TdRow } from '@/lib/gpro/market-file'

const ATTR_FILTERS = [
  { key: 'total', label: 'Total', defMax: 250 },
  { key: 'leadership', label: 'Liderança', defMax: 250 },
  { key: 'rd_mech', label: 'I&D Mecânica', defMax: 250 },
  { key: 'rd_elec', label: 'I&D Eletrônica', defMax: 250 },
  { key: 'rd_aero', label: 'I&D Aerodinâmica', defMax: 250 },
  { key: 'experience', label: 'Experiência', defMax: 400 },
  { key: 'pitstop', label: 'Coordenação de Pitstop', defMax: 250 },
  { key: 'motivation', label: 'Motivação', defMax: 250 },
  { key: 'age', label: 'Idade', defMax: 99 }
]

const SORT_OPTIONS = [
  { value: '---', label: '---' },
  { value: 'total', label: 'Total' },
  { value: 'leadership', label: 'Liderança' },
  { value: 'rd_mech', label: 'I&D Mecânica' },
  { value: 'rd_elec', label: 'I&D Eletrônica' },
  { value: 'rd_aero', label: 'I&D Aerodinâmica' },
  { value: 'experience', label: 'Experiência' },
  { value: 'pitstop', label: 'Coordenação de Pitstop' },
  { value: 'motivation', label: 'Motivação' },
  { value: 'age', label: 'Idade' },
  { value: 'salary', label: 'Salário' },
  { value: 'fee', label: 'Taxa' },
  { value: 'offers', label: 'Ofertas' }
]

export type TdMarketInitial = {
  rows: TdRow[]
  matched: number
  total: number
  sourceUpdatedAt: string | null
  fetchedAt: string
} | null

function formatDate(value: string | null): string {
  if (!value) return '—'
  const date = new Date(value.includes('T') ? value : value.replace(' ', 'T'))
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleString('pt-BR')
}

export function TdMarketPlanner({ initial }: { initial: TdMarketInitial }) {
  const router = useRouter()
  const [ranges, setRanges] = useState<Record<string, { min: string; max: string }>>(() =>
    Object.fromEntries(ATTR_FILTERS.map(a => [a.key, { min: '0', max: String(a.defMax) }]))
  )
  const [salary, setSalary] = useState({ min: '0', max: '990000000' })
  const [fee, setFee] = useState({ min: '0', max: '990000000' })
  const [offers, setOffers] = useState({ min: '0', max: '99' })
  const [limit, setLimit] = useState('20')
  const [sorts, setSorts] = useState<string[]>(['---', '---', '---'])
  const [refreshing, setRefreshing] = useState(false)
  const [pending, setPending] = useState(false)
  const [state, setState] = useState({
    rows: (initial?.rows ?? []) as TdRow[],
    matched: initial?.matched ?? 0,
    total: initial?.total ?? 0,
    sourceUpdatedAt: initial?.sourceUpdatedAt ?? null,
    fetchedAt: initial?.fetchedAt ?? ''
  })

  const requestRef = useRef(0)
  const mountedRef = useRef(false)

  const runQuery = useCallback(async () => {
    const id = ++requestRef.current
    setPending(true)

    const result = await queryMarketAction({
      kind: 'tds',
      ranges: Object.fromEntries(
        ATTR_FILTERS.map(a => [a.key, { min: ranges[a.key]?.min, max: ranges[a.key]?.max }])
      ),
      salary,
      fee,
      offers,
      sorts,
      limit
    })

    if (id !== requestRef.current) return
    setPending(false)

    if (result.error) {
      toast.error(result.error)
      return
    }

    setState(prev => ({
      rows: result.rows as TdRow[],
      matched: result.matched,
      total: result.total,
      sourceUpdatedAt: result.sourceUpdatedAt ?? prev.sourceUpdatedAt,
      fetchedAt: result.fetchedAt || prev.fetchedAt
    }))
  }, [ranges, salary, fee, offers, sorts, limit])

  useEffect(() => {
    if (!mountedRef.current) {
      mountedRef.current = true
      return
    }
    const timeout = setTimeout(() => {
      void runQuery()
    }, 250)
    return () => clearTimeout(timeout)
  }, [runQuery])

  async function handleRefresh() {
    setRefreshing(true)
    try {
      const result = await refreshMarket('tds')
      if (!result.ok) {
        toast.error(result.error ?? 'Não foi possível atualizar o mercado.')
        return
      }
      toast.success(`${result.count} diretores técnicos atualizados.`)
      router.refresh()
      void runQuery()
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Não foi possível atualizar o mercado.'
      )
    } finally {
      setRefreshing(false)
    }
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
          <div className="space-y-1 text-sm">
            <p>
              <strong>{state.total}</strong> diretores técnicos disponíveis
              {state.sourceUpdatedAt
                ? ` • atualizado no GPRO em ${state.sourceUpdatedAt}`
                : ''}
            </p>
            <p className="text-xs text-muted-foreground">
              Baixado em {formatDate(state.fetchedAt || null)} • não consome cota da API
              oficial.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {pending && (
              <span className="text-xs text-muted-foreground">Filtrando...</span>
            )}
            <Button onClick={handleRefresh} disabled={refreshing}>
              {refreshing ? 'Atualizando...' : 'Atualizar do GPRO'}
            </Button>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader className="p-4 pb-2">
            <CardTitle className="text-base">Diretor técnico</CardTitle>
          </CardHeader>
          <CardContent className="p-4 pt-0">
            <table className="w-full text-xs sm:text-sm">
              <tbody>
                {ATTR_FILTERS.map(a => (
                  <tr key={a.key} className="border-b last:border-0">
                    <td className="py-1 pr-2">{a.label}</td>
                    <td className="w-20 py-1">
                      <Input
                        className="h-7 w-full text-center"
                        value={ranges[a.key]?.min ?? '0'}
                        onChange={e =>
                          setRanges(p => ({ ...p, [a.key]: { ...p[a.key], min: e.target.value } }))
                        }
                      />
                    </td>
                    <td className="px-1 text-center">-</td>
                    <td className="w-20 py-1">
                      <Input
                        className="h-7 w-full text-center"
                        value={ranges[a.key]?.max ?? '0'}
                        onChange={e =>
                          setRanges(p => ({ ...p, [a.key]: { ...p[a.key], max: e.target.value } }))
                        }
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>

        <div className="space-y-6 lg:col-span-2">
          <div className="grid gap-6 sm:grid-cols-2">
            <Card>
              <CardHeader className="p-4 pb-2">
                <CardTitle className="text-base">Ordenar por</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 p-4 pt-0">
                {sorts.map((s, i) => (
                  <select
                    key={i}
                    className="h-8 w-full rounded-md border border-input bg-background px-2 text-sm"
                    value={s}
                    onChange={e => setSorts(p => p.map((v, idx) => (idx === i ? e.target.value : v)))}
                  >
                    {SORT_OPTIONS.map(o => (
                      <option key={o.value} value={o.value}>{o.label}</option>
                    ))}
                  </select>
                ))}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="p-4 pb-2">
                <CardTitle className="text-base">Filtração</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 p-4 pt-0">
                {(
                  [
                    ['Salário', salary, setSalary],
                    ['Taxa', fee, setFee],
                    ['Ofertas', offers, setOffers]
                  ] as const
                ).map(([label, val, set]) => (
                  <div key={label} className="flex items-center gap-2">
                    <span className="w-16 text-xs sm:text-sm">{label}</span>
                    <Input className="h-7 w-full text-center" value={val.min}
                      onChange={e => set(p => ({ ...p, min: e.target.value }))} />
                    <span>-</span>
                    <Input className="h-7 w-full text-center" value={val.max}
                      onChange={e => set(p => ({ ...p, max: e.target.value }))} />
                  </div>
                ))}
                <div className="flex items-center gap-2">
                  <span className="w-16 text-xs sm:text-sm">Limite</span>
                  <Input className="h-7 w-20 text-center" value={limit} onChange={e => setLimit(e.target.value)} />
                </div>
                <p className="text-xs text-muted-foreground">
                  Os filtros são aplicados automaticamente.
                </p>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader className="p-4 pb-2">
              <CardTitle className="text-base">Informações</CardTitle>
            </CardHeader>
            <CardContent className="space-y-1 p-4 pt-0 text-xs sm:text-sm">
              <p>
                Visualizado: <strong>{state.rows.length}</strong> de{' '}
                <strong>{state.matched}</strong> encontrados ({state.total} no mercado)
              </p>
              <p>
                Última atualização: <strong>{state.sourceUpdatedAt ?? '—'}</strong>
              </p>
            </CardContent>
          </Card>
        </div>
      </div>

      <div className="space-y-2">
        <h2 className="text-sm font-semibold">Mercado de diretores técnicos</h2>
        <div className="overflow-x-auto rounded-md border">
          <table className="w-full text-xs">
            <thead className="bg-muted/95">
              <tr>
                <th className="px-2 py-1 text-left">Nome</th>
                <th className="px-2 py-1 text-center">Total</th>
                <th className="px-2 py-1 text-center">Lidera.</th>
                <th className="px-2 py-1 text-center">Mecân.</th>
                <th className="px-2 py-1 text-center">Eletrôn.</th>
                <th className="px-2 py-1 text-center">Aerodin.</th>
                <th className="px-2 py-1 text-center">Experi.</th>
                <th className="px-2 py-1 text-center">Pit</th>
                <th className="px-2 py-1 text-center">Motiva.</th>
                <th className="px-2 py-1 text-center">Idade</th>
                <th className="px-2 py-1 text-center">Salário</th>
                <th className="px-2 py-1 text-center">Taxa</th>
                <th className="px-2 py-1 text-center">Ofertas</th>
              </tr>
            </thead>
            <tbody>
              {state.rows.map((d, i) => (
                <tr key={i} className="border-b last:border-0">
                  <td className="px-2 py-1 whitespace-nowrap">
                    <a
                      href={`https://gpro.net/br/TechDProfile.asp?ID=${d.id}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-blue-600 underline hover:text-blue-800"
                    >
                      {d.name}
                    </a>
                  </td>
                  <td className="px-2 py-1 text-center font-semibold">{d.total}</td>
                  <td className="px-2 py-1 text-center">{d.leadership}</td>
                  <td className="px-2 py-1 text-center">{d.rd_mech}</td>
                  <td className="px-2 py-1 text-center">{d.rd_elec}</td>
                  <td className="px-2 py-1 text-center">{d.rd_aero}</td>
                  <td className="px-2 py-1 text-center">{d.experience}</td>
                  <td className="px-2 py-1 text-center">{d.pitstop}</td>
                  <td className="px-2 py-1 text-center">{d.motivation}</td>
                  <td className="px-2 py-1 text-center">{d.age}</td>
                  <td className="px-2 py-1 text-center"><Money value={Number(d.salary)} /></td>
                  <td className="px-2 py-1 text-center"><Money value={Number(d.fee)} /></td>
                  <td className="px-2 py-1 text-center">{d.offers}</td>
                </tr>
              ))}
              {state.rows.length === 0 && (
                <tr>
                  <td colSpan={13} className="px-2 py-6 text-center text-muted-foreground">
                    {state.total === 0
                      ? 'Clique em "Atualizar do GPRO" para baixar o mercado de DTs.'
                      : 'Nenhum diretor técnico atende aos filtros.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
