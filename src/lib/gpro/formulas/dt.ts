import type { TDFormula } from './types'

/**
 * ZS (Zona de Satisfação) por peça do diretor técnico (DT).
 *
 * Port fiel de `org.gproman.model.staff.TechDirector` (ferramenta antiga do
 * usuário), métodos `getWingsSZ()` … `getSuspensionSZ()`. Cada peça devolve um
 * ajuste **sinalizado** que soma ao ZS do piloto:
 *
 *   sz[peça] = ZS_piloto + td.getSZ(peça)
 *
 * A fórmula de cada peça é
 *   `-round(coefExp·experiência + coefAero·rdAero + coefElec·rdElect +
 *            coefMech·rdMech − 2.0)`
 * e usa apenas as skills de P&D relevantes para a peça (liderança e coord. de
 * pit não entram no ZS). Um DT de verdade estreita a zona (valores negativos).
 *
 * `Math.round` do JS bate com o `Math.round` do Java (arredonda .5 para mais),
 * então o port é byte-idêntico para os mesmos inputs.
 */

/** Asas: só aerodinâmica (+ experiência) entra. */
export function calculateTDWingsSZ(td: TDFormula): number {
  return -Math.round(0.0425979 * td.experience + 0.390817 * td.aerodynamics - 2.0)
}

/** Motor: eletrônica + mecânica (+ experiência). */
export function calculateTDEngineSZ(td: TDFormula): number {
  return -Math.round(
    0.042665 * td.experience + 0.218959 * td.electronics + 0.148625 * td.mechanics - 2.0
  )
}

/** Freios: as três P&D + experiência. */
export function calculateTDBrakesSZ(td: TDFormula): number {
  return -Math.round(
    0.06499 * td.experience +
      0.009791 * td.aerodynamics +
      0.08916 * td.electronics +
      0.24292 * td.mechanics -
      2.0
  )
}

/** Câmbio: eletrônica + mecânica (+ experiência). */
export function calculateTDGearboxSZ(td: TDFormula): number {
  return -Math.round(
    0.062533 * td.experience + 0.291894 * td.electronics + 0.065017 * td.mechanics - 2.0
  )
}

/** Suspensão: aerodinâmica + mecânica (+ experiência). */
export function calculateTDSuspensionSZ(td: TDFormula): number {
  return -Math.round(
    0.073354 * td.experience + 0.092522 * td.aerodynamics + 0.259221 * td.mechanics - 2.0
  )
}

/** Ajuste de ZS do DT por peça (soma ao ZS do piloto no planner de treinos). */
export function calculateTDAllSZ(td: TDFormula): {
  wng: number
  eng: number
  bra: number
  gea: number
  sus: number
} {
  return {
    wng: calculateTDWingsSZ(td),
    eng: calculateTDEngineSZ(td),
    bra: calculateTDBrakesSZ(td),
    gea: calculateTDGearboxSZ(td),
    sus: calculateTDSuspensionSZ(td)
  }
}