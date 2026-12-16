import { gunzipSync } from 'node:zlib'
import { normalizeDrivers, type MarketDriver } from './market'

export type MarketKind = 'drivers' | 'tds'

export type MarketRow = { [key: string]: string | number }

export type MarketFileResult = {
  updatedAt: string | null
  rows: MarketRow[]
}

export type TdRow = MarketRow

const TD_KEY_MAP: [string, string[]][] = [
  ['id', ['id']],
  ['name', ['name']],
  ['total', ['oa', 'total']],
  ['leadership', ['lea', 'leadership', 'lideranca']],
  ['rd_mech', ['mec', 'rdmech']],
  ['rd_elec', ['ele', 'rdelec']],
  ['rd_aero', ['aer', 'rdaero']],
  ['experience', ['exp', 'experience', 'experiencia']],
  ['pitstop', ['pit', 'pitstop', 'coordenacaodepitstop']],
  ['motivation', ['mot', 'motivation', 'motivacao']],
  ['age', ['age', 'idade']],
  ['salary', ['sal', 'salary', 'salario']],
  ['fee', ['fee', 'taxa']],
  ['offers', ['off', 'offers', 'ofertas']]
]

const normKey = (value: string) =>
  value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '')

export const DRIVER_FILTER_KEYS = [
  'total',
  'concentration',
  'talent',
  'aggression',
  'experience',
  'technical_knowledge',
  'endurance',
  'charisma',
  'motivation',
  'reputation',
  'weight_kg',
  'age'
] as const

export const TD_FILTER_KEYS = [
  'total',
  'leadership',
  'rd_mech',
  'rd_elec',
  'rd_aero',
  'experience',
  'pitstop',
  'motivation',
  'age'
] as const

export type MarketRange = { min?: number; max?: number }

export type MarketQuery = {
  kind: MarketKind
  ranges: Record<string, MarketRange>
  salary: MarketRange
  fee: MarketRange
  offers: MarketRange
  sorts: string[]
  limit: number
}

export function emptyRanges(kind: MarketKind, defMax: number): Record<string, { min: number; max: number }> {
  const keys = kind === 'drivers' ? DRIVER_FILTER_KEYS : TD_FILTER_KEYS
  return Object.fromEntries(keys.map(key => [key, { min: 0, max: defMax }]))
}

function within(value: number, range: MarketRange | undefined): boolean {
  if (!range) return true
  if (range.min !== undefined && value < range.min) return false
  if (range.max !== undefined && value > range.max) return false
  return true
}

export function queryMarketRows(
  rows: MarketRow[],
  query: MarketQuery
): { rows: MarketRow[]; matched: number } {
  const feeKey = query.kind === 'drivers' ? 'sign_fee' : 'fee'

  const filtered = rows.filter(row => {
    for (const [key, range] of Object.entries(query.ranges)) {
      if (!within(Number(row[key] ?? 0), range)) return false
    }
    return (
      within(Number(row.salary ?? 0), query.salary) &&
      within(Number(row[feeKey] ?? 0), query.fee) &&
      within(Number(row.offers ?? 0), query.offers)
    )
  })

  const sortKeys = query.sorts.filter(key => key !== '---' && key !== '')
  if (sortKeys.length > 0) {
    filtered.sort((a, b) => {
      for (const key of sortKeys) {
        const diff = Number(b[key] ?? 0) - Number(a[key] ?? 0)
        if (diff !== 0) return diff
      }
      return 0
    })
  }

  const limit = Math.max(1, Math.min(500, Math.trunc(query.limit) || 50))
  return { rows: filtered.slice(0, limit), matched: filtered.length }
}

export function normalizeTds(rawList: unknown[]): TdRow[] {
  return rawList
    .map(raw => {
      if (!raw || typeof raw !== 'object') return null
      const lookup: Record<string, unknown> = {}
      for (const [key, value] of Object.entries(raw)) lookup[normKey(key)] = value

      const row: TdRow = {}
      for (const [column, candidates] of TD_KEY_MAP) {
        for (const candidate of candidates) {
          if (lookup[candidate] !== undefined) {
            row[column] =
              column === 'name'
                ? String(lookup[candidate]).trim()
                : Number(lookup[candidate]) || 0
            break
          }
        }
        if (row[column] === undefined) row[column] = column === 'name' ? '—' : 0
      }
      return row
    })
    .filter((row): row is TdRow => row !== null)
}

function getLang(): string {
  return process.env.GPRO_API_LANG?.trim() || 'br'
}

function getBaseUrl(): string {
  const configured = process.env.GPRO_API_BASE_URL?.trim()
  return (configured || 'https://gpro.net').replace(/\/+$/, '')
}

function decodeBody(buffer: Buffer): string {
  const asText = buffer.toString('utf8').replace(/^\uFEFF/, '').trimStart()
  if (asText.startsWith('{') || asText.startsWith('[')) return asText
  return gunzipSync(buffer).toString('utf8').replace(/^\uFEFF/, '')
}

export async function fetchMarketFile(kind: MarketKind): Promise<MarketFileResult> {
  const url = new URL(`/${getLang()}/GetMarketFile.asp`, getBaseUrl())
  url.searchParams.set('market', kind)
  url.searchParams.set('type', 'json')

  const response = await fetch(url, {
    headers: { Accept: 'application/json, application/gzip, */*' },
    cache: 'no-store',
    signal: AbortSignal.timeout(60_000)
  })

  if (!response.ok) {
    throw new Error(`GPRO retornou HTTP ${response.status} ao baixar o mercado.`)
  }

  const text = decodeBody(Buffer.from(await response.arrayBuffer()))

  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    throw new Error('Arquivo de mercado do GPRO em formato inesperado.')
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Arquivo de mercado do GPRO vazio.')
  }

  const record = parsed as Record<string, unknown>
  const updatedAtRaw = record['Last updated'] ?? record['Last updated '] ?? null
  const list = kind === 'drivers' ? record.drivers : record.tds
  const rawList = Array.isArray(list) ? list : []

  const rows: MarketRow[] =
    kind === 'drivers' ? (normalizeDrivers(rawList) as MarketDriver[]) : normalizeTds(rawList)

  return {
    updatedAt: updatedAtRaw != null ? String(updatedAtRaw) : null,
    rows
  }
}
