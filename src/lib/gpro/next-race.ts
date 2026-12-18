// ===== Decisão do cartão "Próxima corrida" do dashboard =====
//
// Fonte primária: cache do endpoint `office` do GPRO. O campo `raceNb` é a
// corrida atual do GPRO, então o cartão passa a espelhar exatamente o que o
// GPRO mostra — sem depender de um horário "chutado" para virar de corrida.
//
// Fallback (office ausente / velho / de outra temporada / fim de temporada):
// calendário da temporada + corte de horário (18h BRT no dia da corrida), que
// é a aproximação usada antes desta mudança.
//
// Observação sobre defasagem: o office só é atualizado no sync. Se o usuário
// não sincronizar depois que o GPRO trocou de corrida, o `raceNb` em cache fica
// atrás até o TTL expirar (aí o fallback assume). Por isso o TTL é um knob.

/** Horário (BRT) a partir do qual o dia de corrida é considerado "passado". */
export const RACE_DAY_CUTOFF_HOUR = 18

/** Idade máxima do cache do office para ainda confiar nele (3 horas). */
export const DEFAULT_OFFICE_TTL_MS = 3 * 60 * 60 * 1000

/** Campos mínimos de uma corrida para a decisão. */
export type NextRaceCandidate = {
  race_number: number
  race_date: string | null | undefined
}

/** Recorte do payload do office usado na decisão. */
export type OfficeForNextRace = {
  seasonNb?: string | number | null
  raceNb?: string | number | null
  endOfSeason?: string | number | null
} | null

// YYYY-MM-DD → ms (meio-dia UTC: estável em qualquer fuso)
function isoToMs(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number)
  return Date.UTC(y, m - 1, d, 12)
}

function hasValidDate(iso: string | null | undefined): iso is string {
  return typeof iso === 'string' && iso !== ''
}

function toNum(value: unknown): number {
  const n = Number(value)
  return Number.isFinite(n) ? n : Number.NaN
}

export function pickNextRace<T extends NextRaceCandidate>(input: {
  races: T[]
  /** "Hoje" (YYYY-MM-DD) no fuso de Brasília. */
  today: string
  /** Hora atual (0–23) no fuso de Brasília. */
  hour: number
  /** Número da temporada ativa; necessário p/ validar o office. */
  activeSeasonNumber: number | null
  /** Payload do cache do office (ou null se nunca sincronizou). */
  office: OfficeForNextRace
  /** ISO de quando o office foi sincronizado (cache.gpro_api_cache.fetched_at). */
  officeFetchedAt: string | null
  /** Sobrescreve o TTL padrão do office. */
  officeTtlMs?: number
}): T | null {
  const {
    races,
    today,
    hour,
    activeSeasonNumber,
    office,
    officeFetchedAt,
    officeTtlMs = DEFAULT_OFFICE_TTL_MS
  } = input
  const todayMs = isoToMs(today)

  // 1) Office fresco e compatível → confia no raceNb do GPRO.
  if (office && officeFetchedAt && activeSeasonNumber != null) {
    const fetchedMs = Date.parse(officeFetchedAt)
    const ageMs = Date.now() - fetchedMs
    const fresh = Number.isFinite(fetchedMs) && ageMs >= 0 && ageMs < officeTtlMs
    const seasonOk = toNum(office.seasonNb) === activeSeasonNumber
    const notEndOfSeason = toNum(office.endOfSeason ?? 0) !== 1

    if (fresh && seasonOk && notEndOfSeason) {
      const gproRaceNumber = toNum(office.raceNb)
      if (Number.isFinite(gproRaceNumber)) {
        // Casa só pelo race_number: o office é a fonte da verdade da corrida
        // atual do GPRO, mesmo que o calendário não tenha data pra ela (ex.:
        // corrida em andamento / começo de temporada). A data serve só de
        // exibição, nunca de filtro — caso contrário uma corrida sem data
        // (Kyalami) seria pulada e o cartão mostraria a corrida seguinte.
        const gproRace = races.find(r => r.race_number === gproRaceNumber)
        if (gproRace) return gproRace
      }
    }
  }

  // 2) Fallback: calendário + corte de horário. O dia de corrida "vira" só a
  //    partir de RACE_DAY_CUTOFF_HOUR (18h BRT), alinhado ao GPRO.
  const hasRaceToday = races.some(r => r.race_date === today)
  const raceDayPassed = hasRaceToday && hour >= RACE_DAY_CUTOFF_HOUR
  return (
    races.find(r => {
      if (!hasValidDate(r.race_date)) return false
      if (r.race_date === today && raceDayPassed) return false
      return isoToMs(r.race_date) >= todayMs
    }) ?? null
  )
}