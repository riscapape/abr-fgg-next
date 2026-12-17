/**
 * Fornecedores de pneu conhecidos do GPRO (paródias), com ids estáveis entre
 * temporadas. Usado como FALLBACK quando o cache do endpoint TyreSuppliers
 * ainda não foi populado (o cache, quando existe, tem prioridade).
 *
 * Fonte: dumps/gpro-public-api.yml (exemplo da resposta de TyreSuppliers).
 */
export const KNOWN_TYRE_SUPPLIERS: Record<number, string> = {
  1: 'Pipirelli',
  2: 'Yokomama',
  3: 'Dunnolop',
  4: 'Badyear',
  5: 'Michelini',
  6: 'Bridgerock',
  7: 'Hancock',
  8: 'Contimental',
  9: 'Avonn'
}

/** Resolve o nome do fornecedor a partir do id (cache primeiro, fallback estático depois). */
export function resolveTyreSupplierName(
  supplierId: number | null,
  cachedName?: string | null
): string | null {
  if (cachedName) return cachedName
  if (supplierId == null || !Number.isFinite(supplierId)) return null
  return KNOWN_TYRE_SUPPLIERS[supplierId] ?? null
}