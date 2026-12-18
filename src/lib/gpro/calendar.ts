import type { GproCalendarResponse } from './api'

export type CalendarRace = {
  race_number: number
  track_gpro_id: number | null
  track_name: string
  date: string | null
}

export type ParsedCalendar = {
  races: CalendarRace[]
  testTrack: { gpro_id: number | null; name: string } | null
}

const MONTHS: Record<string, number> = {
  january: 1,
  jan: 1,
  february: 2,
  feb: 2,
  march: 3,
  mar: 3,
  april: 4,
  apr: 4,
  may: 5,
  june: 6,
  jun: 6,
  july: 7,
  jul: 7,
  august: 8,
  aug: 8,
  september: 9,
  sep: 9,
  sept: 9,
  october: 10,
  oct: 10,
  november: 11,
  nov: 11,
  december: 12,
  dec: 12,
  janeiro: 1,
  fevereiro: 2,
  marco: 3,
  abril: 4,
  maio: 5,
  junho: 6,
  julho: 7,
  agosto: 8,
  setembro: 9,
  outubro: 10,
  novembro: 11,
  dezembro: 12,
  fev: 2,
  abr: 4,
  mai: 5,
  ago: 8,
  set: 9,
  out: 10,
  dez: 12
}

const MONTH_PATTERN = new RegExp(
  `\\b(${Object.keys(MONTHS)
    .sort((a, b) => b.length - a.length)
    .join('|')})\\b`
)

export function normalizeText(value: unknown): string {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
}

export function cleanTrackName(value: unknown): string {
  return String(value ?? '')
    .replace(/\s+GP\s*\(.*\)\s*$/i, '')
    .replace(/\s+GP\s*$/i, '')
    .replace(/\s*\(.*\)\s*$/, '')
    .trim()
}

// Remove tags HTML: a GPRO devolve a data da corrida do dia envolta em
// <font>/<b> (ex.: <font color="yellow"><b>Hoje</b></font>).
function stripHtml(value: string): string {
  return value.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()
}

// Data de hoje (YYYY-MM-DD) no fuso de Brasília — usada para traduzir o
// "Hoje" da GPRO na data real da corrida atual.
function todayInSaoPaulo(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(new Date())
  const get = (t: string) => parts.find(p => p.type === t)?.value ?? '01'
  return `${get('year')}-${get('month')}-${get('day')}`
}

export function parseGproDate(value: unknown): string | null {
  const text = stripHtml(String(value ?? ''))
  if (!text) return null

  // A GPRO marca a corrida do dia como "Hoje" (PT) / "Today" (EN) em vez de
  // uma data. Sem tratar, a corrida atual ficaria sem data no calendário e
  // seria pulada pelo cartão "Próxima corrida" e pelos lembretes de qualificação.
  const lower = text.toLowerCase()
  if (lower === 'hoje' || lower === 'today') return todayInSaoPaulo()

  const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T\s].*)?$/)
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`

  const normalized = text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()

  const yearMatch = normalized.match(/\b(19|20)\d{2}\b/)
  if (!yearMatch) return null
  const year = Number(yearMatch[0])

  const monthMatch = normalized.match(MONTH_PATTERN)
  if (!monthMatch) return null
  const month = MONTHS[monthMatch[1]]
  if (!month) return null

  const withoutYear = normalized.replace(yearMatch[0], ' ')
  const dayMatch = withoutYear.match(/(?:^|\D)(\d{1,2})(?!\d)/)
  if (!dayMatch) return null
  const day = Number(dayMatch[1])
  if (day < 1 || day > 31) return null

  const toIso = (n: number) => String(n).padStart(2, '0')
  return `${year}-${toIso(month)}-${toIso(day)}`
}

type TrackLike = { id: string; name: string; gpro_id: number | null }

export function matchTrack<T extends TrackLike>(
  trackList: T[],
  gproId: unknown,
  name: unknown
): T | null {
  const numericId = Number(gproId)
  if (Number.isFinite(numericId) && numericId > 0) {
    const byId = trackList.find(track => track.gpro_id === numericId)
    if (byId) return byId
  }

  const cleaned = normalizeText(cleanTrackName(name))
  if (!cleaned) return null

  const byClean = trackList.find(track => normalizeText(cleanTrackName(track.name)) === cleaned)
  if (byClean) return byClean

  const byFull = trackList.find(track => normalizeText(track.name) === normalizeText(name))
  return byFull ?? null
}

export function parseCalendar(payload: GproCalendarResponse | null | undefined): ParsedCalendar {
  const events = payload?.events ?? []

  const races: CalendarRace[] = []
  for (const event of events) {
    if (String(event.eventType ?? '').toUpperCase() !== 'R') continue
    const name = cleanTrackName(event.trackName)
    if (!name) continue

    const raceNumber = Math.trunc(Number(event.idx))
    const gproId = Number(event.trackId)

    races.push({
      race_number: Number.isFinite(raceNumber) && raceNumber > 0 ? raceNumber : races.length + 1,
      track_gpro_id: Number.isFinite(gproId) && gproId > 0 ? gproId : null,
      track_name: name,
      date: parseGproDate(event.dateEvent)
    })
  }

  races.sort((a, b) => a.race_number - b.race_number)

  let testTrack: ParsedCalendar['testTrack'] = null
  if (payload?.testTrackName) {
    const gproId = Number(payload.testTrackId)
    testTrack = {
      gpro_id: Number.isFinite(gproId) && gproId > 0 ? gproId : null,
      name: cleanTrackName(payload.testTrackName)
    }
  }

  return { races, testTrack }
}
