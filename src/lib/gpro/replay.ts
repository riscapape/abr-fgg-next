import { fmtLapTime, fmtTotalTime } from './telemetry'

/**
 * Decodifica o `replayData` do endpoint RaceReplay para um manager específico.
 *
 * O GPRO devolve, por volta, um array de objetos de uma chave (o ID do manager)
 * apontando para um array POSICIONAL. Os índices seguem a documentação do
 * OpenAPI (dumps/gpro-public-api.yml, ~linha 15247):
 *
 *  Volta 0:
 *   0 nome · 1 tempo de corrida (ms) · 2 em pits · 3 problema técnico ·
 *   4 pneu gasto · 5 tempo de pit (ms) · 6 livery · 7 pneus de chuva ·
 *   8 erro do piloto · 9 abandonou · 10 posição · 11 nacionalidade · ...
 *  Volta 1+:
 *   0..10 iguais · 11 tempo do erro do piloto (ms)
 *
 * Tempos são acumulados (ms). O tempo da volta N = tempo(N) - tempo(N-1).
 */

export type ReplayLapEntry = {
  lapNb: number
  /** Tempo de corrida acumulado até esta volta (ms). */
  raceTimeMs: number | null
  /** Tempo desta volta (ms) = delta do tempo acumulado. */
  lapTimeMs: number | null
  position: number | null
  inPits: boolean
  techProblem: boolean
  wornTyres: boolean
  driverMistake: boolean
  outOfRace: boolean
  pitTimeMs: number | null
  /** Só a partir da volta 1 (índice 11); na volta 0 é nacionalidade. */
  driverMistakeTimeMs: number | null
}

function num(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

function flag(value: unknown): boolean {
  return num(value) === 1
}

type RawLap = { lapNb?: unknown; managers?: unknown }

export function decodeReplayForManager(
  replayData: unknown,
  managerId: string | number | null | undefined
): ReplayLapEntry[] {
  const entries: ReplayLapEntry[] = []
  if (!Array.isArray(replayData)) return entries

  const targetId =
    managerId === null || managerId === undefined ? null : String(managerId).trim()
  if (!targetId) return entries

  // Garante ordem por volta (o payload já costuma vir ordenado).
  const laps = [...replayData].sort((a, b) => {
    const la = num((a as RawLap)?.lapNb) ?? 0
    const lb = num((b as RawLap)?.lapNb) ?? 0
    return la - lb
  })

  let prevRaceTime: number | null = null

  for (const lap of laps) {
    const managers = (lap as RawLap)?.managers
    if (!Array.isArray(managers)) continue

    for (const row of managers) {
      if (!row || typeof row !== 'object') continue
      const id = Object.keys(row as object)[0]
      if (id !== targetId) continue

      const arr = (row as Record<string, unknown>)[id]
      if (!Array.isArray(arr)) continue

      const lapNb = num((lap as RawLap)?.lapNb) ?? entries.length
      const raceTimeMs = num(arr[1])
      const lapTimeMs =
        prevRaceTime !== null && raceTimeMs !== null ? raceTimeMs - prevRaceTime : null

      entries.push({
        lapNb,
        raceTimeMs,
        lapTimeMs,
        position: num(arr[10]),
        inPits: flag(arr[2]),
        techProblem: flag(arr[3]),
        wornTyres: flag(arr[4]),
        driverMistake: flag(arr[8]),
        outOfRace: flag(arr[9]),
        pitTimeMs: num(arr[5]),
        driverMistakeTimeMs: lapNb > 0 ? num(arr[11]) : null
      })

      if (raceTimeMs !== null) prevRaceTime = raceTimeMs
      break
    }
  }

  return entries
}

/** Resume a corrida do manager a partir das voltas decodificadas. */
export type ReplaySummary = {
  laps: number
  finishPosition: number | null
  totalTimeMs: number | null
  finished: boolean
  pitCount: number
  techProblemCount: number
  mistakeCount: number
}

export function summarizeReplay(entries: ReplayLapEntry[]): ReplaySummary | null {
  if (entries.length === 0) return null
  const last = entries[entries.length - 1]
  return {
    laps: last.lapNb,
    finishPosition: last.position,
    totalTimeMs: last.raceTimeMs,
    finished: !last.outOfRace,
    pitCount: entries.filter(e => e.inPits).length,
    techProblemCount: entries.filter(e => e.techProblem).length,
    mistakeCount: entries.filter(e => e.driverMistake).length
  }
}

/** Formata ms como tempo de volta (m:ss.mmm). */
export function fmtMs(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || !Number.isFinite(ms)) return '—'
  return fmtLapTime(ms / 1000)
}

/** Formata ms como tempo total (h:mm:ss ou m:ss). */
export function fmtTotalMs(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || !Number.isFinite(ms)) return '—'
  return fmtTotalTime(ms / 1000)
}