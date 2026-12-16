import { eq } from 'drizzle-orm'
import { db } from '@/db/client'
import { gproMarketCache } from '@/db/schema'
import {
  fetchMarketFile,
  queryMarketRows,
  type MarketKind,
  type MarketQuery,
  type MarketRow
} from '@/lib/gpro/market-file'

const MARKET_TTL_MS = 60 * 60 * 1000
const MEMORY_TTL_MS = 5 * 60 * 1000

export type MarketSnapshot = {
  kind: MarketKind
  rows: MarketRow[]
  sourceUpdatedAt: string | null
  fetchedAt: string
  stale: boolean
}

export type MarketQueryResult = {
  rows: MarketRow[]
  matched: number
  total: number
  sourceUpdatedAt: string | null
  fetchedAt: string
}

const memory = new Map<MarketKind, { snapshot: MarketSnapshot; loadedAt: number }>()

function isStale(fetchedAt: string): boolean {
  return Date.now() - Date.parse(fetchedAt) > MARKET_TTL_MS
}

function memoize(snapshot: MarketSnapshot): MarketSnapshot {
  memory.set(snapshot.kind, { snapshot, loadedAt: Date.now() })
  return snapshot
}

function fromMemory(kind: MarketKind): MarketSnapshot | null {
  const entry = memory.get(kind)
  if (!entry) return null
  if (Date.now() - entry.loadedAt > MEMORY_TTL_MS) {
    memory.delete(kind)
    return null
  }
  return { ...entry.snapshot, stale: isStale(entry.snapshot.fetchedAt) }
}

export async function getCachedMarket(kind: MarketKind): Promise<MarketSnapshot | null> {
  const memoized = fromMemory(kind)
  if (memoized) return memoized

  const rows = await db
    .select()
    .from(gproMarketCache)
    .where(eq(gproMarketCache.kind, kind))
    .limit(1)

  const row = rows[0]
  if (!row) return null

  return memoize({
    kind: row.kind,
    rows: (row.payload as MarketRow[]) ?? [],
    sourceUpdatedAt: row.source_updated_at,
    fetchedAt: row.fetched_at,
    stale: isStale(row.fetched_at)
  })
}

export async function getMarket(
  kind: MarketKind,
  options: { force?: boolean } = {}
): Promise<MarketSnapshot> {
  const cached = await getCachedMarket(kind)
  if (cached && !cached.stale && !options.force) return cached

  try {
    const result = await fetchMarketFile(kind)
    const fetchedAt = new Date().toISOString()

    await db
      .insert(gproMarketCache)
      .values({
        kind,
        source_updated_at: result.updatedAt,
        payload: result.rows,
        fetched_at: fetchedAt
      })
      .onConflictDoUpdate({
        target: gproMarketCache.kind,
        set: {
          source_updated_at: result.updatedAt,
          payload: result.rows,
          fetched_at: fetchedAt
        }
      })

    return memoize({
      kind,
      rows: result.rows,
      sourceUpdatedAt: result.updatedAt,
      fetchedAt,
      stale: false
    })
  } catch (error) {
    if (cached) return cached
    throw error
  }
}

export async function queryMarket(query: MarketQuery): Promise<MarketQueryResult> {
  const snapshot = await getCachedMarket(query.kind)
  if (!snapshot) {
    return {
      rows: [],
      matched: 0,
      total: 0,
      sourceUpdatedAt: null,
      fetchedAt: ''
    }
  }

  const rows = queryMarketRows(snapshot.rows, query)

  return {
    rows: rows.rows,
    matched: rows.matched,
    total: snapshot.rows.length,
    sourceUpdatedAt: snapshot.sourceUpdatedAt,
    fetchedAt: snapshot.fetchedAt
  }
}
