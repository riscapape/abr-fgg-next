// ===== Contagem regressiva para qualy/corrida =====
//
// O endpoint `office` do GPRO devolve `secondsLeftQual` e `secondsLeft`
// (segundos até o início da qualy e da corrida, respectivamente). O valor é
// fotografado no momento do sync, então corrigimos pelo tempo decorrido desde
// `fetchedAt`. É uma aproximação honesta: o valor exato só é renovado no sync.

import type { GproOfficeResponse } from './api'

export type CountdownInfo = {
  /** Segundos até a corrida (negativo = já passou). null = office sem o campo. */
  raceSeconds: number | null
  /** Segundos até a qualy (negativo = já passou). null = office sem o campo. */
  qualSeconds: number | null
}

function toNum(value: unknown): number | null {
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

export function computeCountdown(
  office: GproOfficeResponse | null | undefined,
  fetchedAt: string | null | undefined
): CountdownInfo {
  let elapsedS = 0
  if (fetchedAt) {
    const fetchedMs = new Date(fetchedAt).getTime()
    if (Number.isFinite(fetchedMs)) {
      elapsedS = Math.max(0, Math.floor((Date.now() - fetchedMs) / 1000))
    }
  }

  const race = toNum(office?.secondsLeft)
  const qual = toNum(office?.secondsLeftQual)

  return {
    raceSeconds: race != null ? race - elapsedS : null,
    qualSeconds: qual != null ? qual - elapsedS : null
  }
}

/** Formata segundos restantes em "Xd Yh" / "Xh Ym" / "Ym". */
export function formatCountdown(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds))
  const d = Math.floor(s / 86_400)
  const h = Math.floor((s % 86_400) / 3_600)
  const m = Math.floor((s % 3_600) / 60)
  if (d > 0) return `${d}d ${h}h`
  if (h > 0) return `${h}h ${m}m`
  return `${m}m`
}