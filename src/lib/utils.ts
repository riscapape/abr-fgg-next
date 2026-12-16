import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " "
}

function codePointToChar(code: number, fallback: string): string {
  if (!Number.isInteger(code) || code < 0 || code > 0x10ffff) return fallback
  try {
    return String.fromCodePoint(code)
  } catch {
    return fallback
  }
}

/**
 * Converte entidades HTML devolvidas pela API do GPRO em texto legível
 * (ex.: `Sz&#252;cs` → `Szücs`, `G&#225;bor` → `Gábor`, `&aacute;` → `á`).
 * Trata entidades numéricas decimais/hexadecimais e um subconjunto de nomeadas.
 */
export function decodeHtmlEntities(value: unknown): string {
  if (value === null || value === undefined) return ""
  let text = String(value)

  text = text.replace(/&#(\d+);/g, (match, code) => codePointToChar(Number(code), match))
  text = text.replace(/&#x([0-9a-fA-F]+);/g, (match, code) =>
    codePointToChar(parseInt(code, 16), match)
  )
  text = text.replace(/&([a-zA-Z]+);/g, (match, name) => {
    const key = String(name).toLowerCase()
    return key in NAMED_ENTITIES ? NAMED_ENTITIES[key] : match
  })

  return text
}
