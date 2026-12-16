import { and, desc, eq } from 'drizzle-orm'
import { db } from '@/db/client'
import { gproApiCache, gproConnections, gproSyncLogs } from '@/db/schema'
import { decryptSecret, encryptSecret } from '@/lib/gpro/crypto'

export type GproConnectionStatus = 'ok' | 'token_invalid' | 'error'

export type GproConnectionView = {
  userId: string
  name: string | null
  group: string | null
  managerId: string | null
  status: GproConnectionStatus
  lastSyncAt: string | null
  lastQuotaRemaining: number | null
  lastError: string | null
  createdAt: string
  updatedAt: string
}

export type GproConnectionState = 'connected' | 'pending' | 'error'

export function getGproConnectionState(
  connection: GproConnectionView | null
): GproConnectionState {
  if (!connection) return 'pending'
  return connection.status === 'ok' ? 'connected' : 'error'
}

const CONNECTION_COLUMNS = {
  userId: gproConnections.user_id,
  name: gproConnections.gpro_name,
  group: gproConnections.gpro_group,
  managerId: gproConnections.gpro_manager_id,
  status: gproConnections.status,
  lastSyncAt: gproConnections.last_sync_at,
  lastQuotaRemaining: gproConnections.last_quota_remaining,
  lastError: gproConnections.last_error,
  createdAt: gproConnections.created_at,
  updatedAt: gproConnections.updated_at
}

export async function getGproConnection(userId: string): Promise<GproConnectionView | null> {
  const rows = await db
    .select(CONNECTION_COLUMNS)
    .from(gproConnections)
    .where(eq(gproConnections.user_id, userId))
    .limit(1)
  return rows[0] ?? null
}

export async function getGproToken(userId: string): Promise<string | null> {
  const rows = await db
    .select({ token_cipher: gproConnections.token_cipher })
    .from(gproConnections)
    .where(eq(gproConnections.user_id, userId))
    .limit(1)

  const row = rows[0]
  // Sem conexão no banco = sem token. Cada usuário precisa conectar o PRÓPRIO token.
  // (Não existe mais fallback para token único no ambiente.)
  if (!row) return null
  return decryptSecret(row.token_cipher)
}

export async function saveGproConnection(
  userId: string,
  token: string,
  info: { managerId?: string | null; name?: string | null; group?: string | null }
) {
  const now = new Date().toISOString()
  const tokenCipher = encryptSecret(token.trim())
  const managerId = info.managerId ?? null
  const name = info.name ?? null
  const group = info.group ?? null

  await db
    .insert(gproConnections)
    .values({
      user_id: userId,
      token_cipher: tokenCipher,
      gpro_manager_id: managerId,
      gpro_name: name,
      gpro_group: group,
      status: 'ok',
      last_sync_at: null,
      last_quota_remaining: null,
      last_error: null,
      created_at: now,
      updated_at: now
    })
    .onConflictDoUpdate({
      target: gproConnections.user_id,
      set: {
        token_cipher: tokenCipher,
        gpro_manager_id: managerId,
        gpro_name: name,
        gpro_group: group,
        status: 'ok',
        last_error: null,
        updated_at: now
      }
    })
}

export async function updateGproConnection(
  userId: string,
  patch: {
    status?: GproConnectionStatus
    lastSyncAt?: string | null
    lastQuotaRemaining?: number | null
    lastError?: string | null
    name?: string | null
    group?: string | null
    managerId?: string | null
  }
) {
  const set: Partial<typeof gproConnections.$inferInsert> = {
    updated_at: new Date().toISOString()
  }
  if (patch.status !== undefined) set.status = patch.status
  if (patch.lastSyncAt !== undefined) set.last_sync_at = patch.lastSyncAt
  if (patch.lastQuotaRemaining !== undefined) set.last_quota_remaining = patch.lastQuotaRemaining
  if (patch.lastError !== undefined) set.last_error = patch.lastError
  if (patch.name !== undefined) set.gpro_name = patch.name
  if (patch.group !== undefined) set.gpro_group = patch.group
  if (patch.managerId !== undefined) set.gpro_manager_id = patch.managerId

  await db.update(gproConnections).set(set).where(eq(gproConnections.user_id, userId))
}

export async function deleteGproConnection(userId: string) {
  await db
    .delete(gproApiCache)
    .where(eq(gproApiCache.user_id, userId))
  await db.delete(gproConnections).where(eq(gproConnections.user_id, userId))
}

export async function logGproSync(entry: {
  userId: string
  endpoint: string
  httpStatus?: number | null
  quotaRemaining?: number | null
  durationMs?: number | null
  ok: boolean
  error?: string | null
}) {
  try {
    await db.insert(gproSyncLogs).values({
      user_id: entry.userId,
      endpoint: entry.endpoint,
      http_status: entry.httpStatus ?? null,
      quota_remaining: entry.quotaRemaining ?? null,
      duration_ms: entry.durationMs ?? null,
      ok: entry.ok,
      error: entry.error ?? null,
      created_at: new Date().toISOString()
    })
  } catch {
    // Logging nunca deve derrubar o sync.
  }
}

export type GproCacheScope = { season?: number; raceNumber?: number }

export async function cacheGproPayload(
  userId: string,
  endpointKey: string,
  payload: unknown,
  scope: GproCacheScope = {}
) {
  const now = new Date().toISOString()
  const season = scope.season ?? 0
  const raceNumber = scope.raceNumber ?? 0
  await db
    .insert(gproApiCache)
    .values({
      user_id: userId,
      endpoint_key: endpointKey,
      season,
      race_number: raceNumber,
      payload,
      fetched_at: now
    })
    .onConflictDoUpdate({
      target: [
        gproApiCache.user_id,
        gproApiCache.endpoint_key,
        gproApiCache.season,
        gproApiCache.race_number
      ],
      set: { payload, fetched_at: now }
    })
}

export async function getCachedGproPayload<T = unknown>(
  userId: string,
  endpointKey: string,
  scope: GproCacheScope = {}
): Promise<{ payload: T; fetchedAt: string } | null> {
  const season = scope.season ?? 0
  const raceNumber = scope.raceNumber ?? 0
  const rows = await db
    .select({ payload: gproApiCache.payload, fetched_at: gproApiCache.fetched_at })
    .from(gproApiCache)
    .where(
      and(
        eq(gproApiCache.user_id, userId),
        eq(gproApiCache.endpoint_key, endpointKey),
        eq(gproApiCache.season, season),
        eq(gproApiCache.race_number, raceNumber)
      )
    )
    .orderBy(desc(gproApiCache.fetched_at))
    .limit(1)

  const row = rows[0]
  if (!row) return null
  return { payload: row.payload as T, fetchedAt: row.fetched_at }
}
