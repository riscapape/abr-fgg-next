'use server'

import { revalidatePath } from 'next/cache'
import { requireUser } from '@/lib/auth'
import {
  GproApiError,
  GproAuthError,
  gproRequest,
  type GproMenuResponse
} from '@/lib/gpro/api'
import { syncUserGpro, type GproSyncResult } from '@/lib/gpro/sync'
import {
  deleteGproConnection,
  saveGproConnection
} from '@/lib/services/gpro-connection'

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
    syncError = error instanceof Error ? error.message : 'Erro ao sincronizar com o GPRO.'
  }

  revalidateGproPages()
  return { ok: true, error: null, sync, syncError }
}

export async function syncGproNow(): Promise<SyncGproResult> {
  const user = await requireUser()

  try {
    const sync = await syncUserGpro(user.id)
    return { sync, error: null }
  } catch (error) {
    return {
      sync: null,
      error: error instanceof Error ? error.message : 'Erro ao sincronizar com o GPRO.'
    }
  } finally {
    revalidateGproPages()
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
