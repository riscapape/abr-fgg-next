'use server'

import { revalidatePath } from 'next/cache'
import { requireUser } from '@/lib/auth'
import {
  GproApiError,
  GproAuthError,
  gproRequest,
  type GproMenuResponse,
  type GproPracticeResponse,
  type GproSponsorProfileResponse,
  type GproTestingResponse
} from '@/lib/gpro/api'
import {
  mapGproPracticeLaps,
  mapGproQ1Setup,
  mapGproTesting,
  mapGproTestingCarWear,
  mapGproWeather
} from '@/lib/gpro/api-mappers'
import { syncUserGpro, type GproSyncResult } from '@/lib/gpro/sync'
import {
  cacheGproPayload,
  deleteGproConnection,
  getCachedGproPayload,
  getGproToken,
  saveGproConnection
} from '@/lib/services/gpro-connection'
import {
  saveGproSnapshot,
  savePracticeSnapshotForUser,
  saveTestDataForUser
} from '@/lib/services/user-data'

export type ConnectGproResult = {
  ok: boolean
  error: string | null
  sync: GproSyncResult | null
  syncError: string | null
}

export type SyncGproResult = {
  sync: GproSyncResult | null
  error: string | null
}

function revalidateGproPages() {
  revalidatePath('/account/profile')
  revalidatePath('/dashboard')
  revalidatePath('/dados')
  // Páginas alimentadas pelo sync completo (replay/classificatório/setup,
  // classificação do grupo, patrocínios, treinos, carro, piloto e testes).
  revalidatePath('/corrida')
  revalidatePath('/grupo')
  revalidatePath('/sponsors')
  revalidatePath('/economia')
  revalidatePath('/qualys')
  revalidatePath('/car')
  revalidatePath('/driver')
  revalidatePath('/testes')
}

export async function connectGproToken(token: string): Promise<ConnectGproResult> {
  const user = await requireUser()
  const cleanToken = token.trim()

  if (!cleanToken) {
    return { ok: false, error: 'Informe o token da API do GPRO.', sync: null, syncError: null }
  }
  if (cleanToken.length < 20) {
    return {
      ok: false,
      error: 'Token inválido. Copie o token completo em app.gpro.net/apiaccess.',
      sync: null,
      syncError: null
    }
  }

  try {
    const { data } = await gproRequest<GproMenuResponse>(cleanToken, 'Menu')
    const managerName = [data.fName, data.lName].filter(Boolean).join(' ').trim() || null

    await saveGproConnection(user.id, cleanToken, {
      managerId: data.IDM != null ? String(data.IDM) : null,
      name: managerName,
      group: data.group != null ? String(data.group) : null
    })
  } catch (error) {
    const message =
      error instanceof GproAuthError
        ? 'Token inválido ou expirado. Gere um novo token em app.gpro.net/apiaccess.'
        : error instanceof GproApiError
          ? `Não foi possível validar o token no GPRO: ${error.message}`
          : error instanceof Error
            ? error.message
            : 'Não foi possível validar o token no GPRO.'

    return { ok: false, error: message, sync: null, syncError: null }
  }

  let sync: GproSyncResult | null = null
  let syncError: string | null = null

  try {
    sync = await syncUserGpro(user.id)
  } catch (error) {
    syncError = error instanceof Error ? error.message : 'Erro ao atualizar os dados do GPRO.'
  }

  revalidateGproPages()
  return { ok: true, error: null, sync, syncError }
}

export async function syncGproNow(): Promise<SyncGproResult> {
  const user = await requireUser()

  try {
    // Clique explícito em "Sincronizar tudo": força a re-busca dos dados com
    // TTL (replay, classificação, classificatório e patrocínios). A reserva
    // de cota da API do GPRO continua valendo para interromper o sync a tempo.
    const sync = await syncUserGpro(user.id, { force: true })
    return { sync, error: null }
  } catch (error) {
    return {
      sync: null,
      error: error instanceof Error ? error.message : 'Erro ao atualizar os dados do GPRO.'
    }
  } finally {
    revalidateGproPages()
  }
}

export type SyncPracticeResult = {
  ok: boolean
  laps: number
  error: string | null
}

/**
 * Sincronização dedicada dos treinos (página Qualys): faz UMA chamada ao
 * endpoint Practice e grava clima + voltas (`practice_laps`) no race_data.
 * Economiza cota por não rodar o sync completo.
 */
export async function syncPracticeNow(): Promise<SyncPracticeResult> {
  const user = await requireUser()

  let token: string | null
  try {
    token = await getGproToken(user.id)
  } catch {
    return {
      ok: false,
      laps: 0,
      error: 'Não foi possível ler seu token do GPRO. Reconecte sua conta em Minha conta.'
    }
  }
  if (!token) {
    return {
      ok: false,
      laps: 0,
      error: 'Conecte sua conta do GPRO primeiro (Minha conta → Conexão GPRO).'
    }
  }

  try {
    const { data } = await gproRequest<GproPracticeResponse>(token, 'Practice')
    await cacheGproPayload(user.id, 'practice', data).catch(() => {})

    const practiceLaps = mapGproPracticeLaps(data.lapsDone)
    await savePracticeSnapshotForUser(user.id, {
      ...mapGproWeather(data),
      practice_laps: practiceLaps,
      q1_setup: mapGproQ1Setup(data.q1LapData)
    })

    revalidatePath('/economia')
  revalidatePath('/qualys')
    revalidatePath('/dados')

    return { ok: true, laps: Object.keys(practiceLaps).length, error: null }
  } catch (error) {
    const message =
      error instanceof GproAuthError
        ? 'Token do GPRO inválido ou expirado. Gere um novo token em app.gpro.net/apiaccess e reconecte.'
        : error instanceof Error
          ? error.message
          : 'Erro ao atualizar os treinos.'
    return { ok: false, laps: 0, error: message }
  }
}

export type SyncTestingResult = {
  ok: boolean
  stints: number
  error: string | null
}

/**
 * Sincronização dedicada dos testes (página Testes): faz UMA chamada ao
 * endpoint Testing e grava temperatura/clima do teste + desgaste/nível das
 * peças do carro. Os stints ficam no cache para a tabela. Economiza cota.
 */
export async function syncTestingNow(): Promise<SyncTestingResult> {
  const user = await requireUser()

  let token: string | null
  try {
    token = await getGproToken(user.id)
  } catch {
    return {
      ok: false,
      stints: 0,
      error: 'Não foi possível ler seu token do GPRO. Reconecte sua conta em Minha conta.'
    }
  }
  if (!token) {
    return {
      ok: false,
      stints: 0,
      error: 'Conecte sua conta do GPRO primeiro (Minha conta → Conexão GPRO).'
    }
  }

  try {
    const { data } = await gproRequest<GproTestingResponse>(token, 'Testing')
    await cacheGproPayload(user.id, 'testing', data).catch(() => {})

    // Temperatura/clima do teste
    const testMap = mapGproTesting(data)
    if (testMap.test_temp != null || testMap.test_weather) {
      await saveTestDataForUser(
        user.id,
        Number(testMap.test_temp ?? 0),
        String(testMap.test_weather ?? 'seco')
      )
    }

    // Desgaste/nível das peças do carro
    const carWear = mapGproTestingCarWear(data)
    if (Object.keys(carWear).length > 0) {
      await saveGproSnapshot(user.id, { car: carWear })
    }

    revalidatePath('/testes')
    revalidatePath('/desgaste')
    revalidatePath('/dados')
    revalidatePath('/dashboard')

    const stints = Array.isArray(data.stintsDone) ? data.stintsDone.length : 0
    return { ok: true, stints, error: null }
  } catch (error) {
    const message =
      error instanceof GproAuthError
        ? 'Token do GPRO inválido ou expirado. Gere um novo token em app.gpro.net/apiaccess e reconecte.'
        : error instanceof Error
          ? error.message
          : 'Erro ao atualizar os testes.'
    return { ok: false, stints: 0, error: message }
  }
}

export async function disconnectGproToken(): Promise<{ ok: boolean; error: string | null }> {
  const user = await requireUser()

  try {
    await deleteGproConnection(user.id)
    revalidateGproPages()
    return { ok: true, error: null }
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Erro ao desconectar o GPRO.'
    }
  }
}


export type SponsorProfileResult = {
  ok: boolean
  profile: GproSponsorProfileResponse | null
  error: string | null
}

const SPONSOR_PROFILE_TTL_MS = 60 * 60 * 1000

/** Busca o perfil de um patrocinador (endpoint NegotiateSponsor), com cache de 1h. */
export async function getSponsorProfile(sponsorId: number): Promise<SponsorProfileResult> {
  const user = await requireUser()
  if (!Number.isFinite(sponsorId) || sponsorId <= 0) {
    return { ok: false, profile: null, error: 'ID de patrocinador inválido.' }
  }

  try {
    const token = await getGproToken(user.id)
    if (!token) {
      return { ok: false, profile: null, error: 'Conecte sua conta do GPRO primeiro.' }
    }

    const scope = { season: 0, raceNumber: sponsorId }
    const cached = await getCachedGproPayload<GproSponsorProfileResponse>(
      user.id,
      'sponsor_profile',
      scope
    ).catch(() => null)
    if (cached && Date.now() - Date.parse(cached.fetchedAt) < SPONSOR_PROFILE_TTL_MS) {
      return { ok: true, profile: cached.payload, error: null }
    }

    const { data } = await gproRequest<GproSponsorProfileResponse>(
      token,
      'NegotiateSponsor',
      { params: { id: sponsorId } }
    )
    await cacheGproPayload(user.id, 'sponsor_profile', data, scope).catch(() => {})
    if (data.errorMsg) {
      return { ok: false, profile: null, error: String(data.errorMsg) }
    }
    return { ok: true, profile: data, error: null }
  } catch (error) {
    if (error instanceof GproAuthError) {
      return { ok: false, profile: null, error: 'Token do GPRO inválido. Reconecte sua conta.' }
    }
    const message =
      error instanceof Error ? error.message : 'Não foi possível carregar o perfil do patrocinador.'
    return { ok: false, profile: null, error: message }
  }
}
