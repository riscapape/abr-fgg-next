'use server'

import { revalidatePath } from 'next/cache'
import { requireUser } from '@/lib/auth'
import { getMarket, queryMarket, type MarketQueryResult } from '@/lib/services/market-cache'
import {
  DRIVER_FILTER_KEYS,
  TD_FILTER_KEYS,
  type MarketKind,
  type MarketQuery,
  type MarketRange
} from '@/lib/gpro/market-file'

export type RefreshMarketResult = {
  ok: boolean
  count: number
  updatedAt: string | null
  error: string | null
}

export type MarketQueryInput = {
  kind: MarketKind
  ranges: Record<string, { min?: number | string; max?: number | string }>
  salary?: { min?: number | string; max?: number | string }
  fee?: { min?: number | string; max?: number | string }
  offers?: { min?: number | string; max?: number | string }
  sorts?: string[]
  limit?: number | string
}

export type QueryMarketResult = MarketQueryResult & { error: string | null }

function toNumber(value: unknown): number | undefined {
  if (value === null || value === undefined || value === '') return undefined
  const n = Number(String(value).replace(',', '.'))
  return Number.isFinite(n) ? n : undefined
}

function sanitizeRange(input: { min?: number | string; max?: number | string } | undefined): MarketRange {
  return { min: toNumber(input?.min), max: toNumber(input?.max) }
}

function sanitizeQuery(input: MarketQueryInput): MarketQuery {
  const kind: MarketKind = input.kind === 'tds' ? 'tds' : 'drivers'
  const allowed = kind === 'drivers' ? DRIVER_FILTER_KEYS : TD_FILTER_KEYS
  const ranges: Record<string, MarketRange> = {}
  for (const key of allowed) {
    ranges[key] = sanitizeRange(input.ranges?.[key])
  }

  const limit = Math.max(1, Math.min(500, Math.trunc(toNumber(input.limit) ?? 50)))

  const sortable = new Set<string>([
    ...allowed,
    'salary',
    kind === 'drivers' ? 'sign_fee' : 'fee',
    'offers'
  ])
  const sorts = Array.isArray(input.sorts)
    ? input.sorts
        .slice(0, 3)
        .map(String)
        .filter(key => key === '---' || sortable.has(key))
    : []

  return {
    kind,
    ranges,
    salary: sanitizeRange(input.salary),
    fee: sanitizeRange(input.fee),
    offers: sanitizeRange(input.offers),
    sorts,
    limit
  }
}

export async function refreshMarket(kind: MarketKind): Promise<RefreshMarketResult> {
  await requireUser()

  try {
    const snapshot = await getMarket(kind, { force: true })
    revalidatePath(kind === 'drivers' ? '/mercado' : '/mercado-dt')

    return {
      ok: true,
      count: snapshot.rows.length,
      updatedAt: snapshot.sourceUpdatedAt ?? snapshot.fetchedAt,
      error: null
    }
  } catch (error) {
    return {
      ok: false,
      count: 0,
      updatedAt: null,
      error:
        error instanceof Error
          ? error.message
          : 'Não foi possível baixar o mercado do GPRO.'
    }
  }
}

export async function queryMarketAction(input: MarketQueryInput): Promise<QueryMarketResult> {
  await requireUser()

  try {
    const result = await queryMarket(sanitizeQuery(input))
    return { ...result, error: null }
  } catch (error) {
    return {
      rows: [],
      matched: 0,
      total: 0,
      sourceUpdatedAt: null,
      fetchedAt: '',
      error:
        error instanceof Error ? error.message : 'Não foi possível filtrar o mercado.'
    }
  }
}
