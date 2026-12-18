import { and, eq, gte, isNotNull, lte } from 'drizzle-orm'
import { db } from '@/db/client'
import {
  gproConnections,
  notificationLogs,
  profiles,
  pushSubscriptions,
  qualyResults,
  seasonRaces,
  seasons,
  tracks,
  type QualyResultRow
} from '@/db/schema'
import {
  GproAuthError,
  gproRequest,
  type GproOfficeResponse
} from '@/lib/gpro/api'
import {
  cacheGproPayload,
  getCachedGproPayload,
  getGproToken,
  updateGproConnection
} from '@/lib/services/gpro-connection'
import { sendPushToUser } from '@/lib/services/push'

/**
 * Lembrete de qualificação (cron 8h/12h, horário de Brasília).
 *
 * Regra: no "dia da corrida" (race_date do calendário GPRO, com janela
 * configurável), avisar por push quem AINDA NÃO fez a qualificação.
 *
 * Checagem híbrida (ordem, da mais barata para a mais cara):
 *  1. `qualy_results` local do usuário na corrida (sinal positivo: usuário
 *     aparece no grid com volta) → qualificado, sem custo de API.
 *  2. Cache `office` recente (< 3h) DA MESMA corrida com doneQ1/doneQ2 = 1
 *     (sinal positivo) → qualificado, sem custo de API.
 *  3. Chamada fresca ao `office` do GPRO (1 por usuário, com teto diário e
 *     reserva de cota) → decisão definitiva.
 *  4. Sem conseguir verificar → NÃO notifica (evita alarme falso) e loga.
 *
 * Sinais negativos de cache são ignorados de propósito: o office cacheado
 * pode ser anterior à volta de qualificação do usuário.
 */

export type QualifySlot = '08' | '12'

const OFFICE_CACHE_TTL_MS = 3 * 60 * 60 * 1000
const DEFAULT_MAX_OFFICE_CALLS = 40

export type QualifyReminderRace = {
  raceNumber: number
  raceDate: string | null
  trackName: string | null
}

export type QualifyReminderUserResult = {
  userId: string
  raceNumber: number
  outcome: 'sent' | 'skipped_qualified' | 'skipped_unverified' | 'failed'
  source: string
  error?: string
}

export type QualifyReminderResult = {
  ok: boolean
  slot: QualifySlot
  timeZone: string
  today: string
  window: { from: string; to: string }
  season: number | null
  races: QualifyReminderRace[]
  totals: {
    subscribers: number
    notified: number
    skippedQualified: number
    skippedUnverified: number
    failed: number
  }
  officeCallsUsed: number
  details: QualifyReminderUserResult[]
}

type QualifyCheck = {
  status: 'qualified' | 'not-qualified' | 'unverified'
  source: string
}

function todayInTimeZone(timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(new Date())
}

/** Desloca uma data ISO (YYYY-MM-DD) em dias, sem depender do fuso local. */
function shiftDate(iso: string, days: number): string {
  const date = new Date(`${iso}T12:00:00Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

function isDoneFlag(value: unknown): boolean {
  return value === 1 || value === '1'
}

type QualifyField = 'doneQ1' | 'doneQ2' | 'both'

function officeSaysQualified(payload: GproOfficeResponse, field: QualifyField): boolean {
  if (field === 'doneQ2') return isDoneFlag(payload.doneQ2)
  if (field === 'both') return isDoneFlag(payload.doneQ1) && isDoneFlag(payload.doneQ2)
  return isDoneFlag(payload.doneQ1)
}

/** O usuário está no grid de qualy (q1/q2/sg) com volta registrada? */
function userInQualyGrid(
  row: { q1: QualyResultRow[] | null; q2: QualyResultRow[] | null; sg: QualyResultRow[] | null },
  managerId: string
): boolean {
  const matches = (rows: QualyResultRow[] | null) =>
    (rows ?? []).some(
      entry =>
        String(entry.IDM ?? '') === managerId &&
        typeof entry.lapTime === 'string' &&
        entry.lapTime.trim() !== ''
    )
  return matches(row.q1) || matches(row.q2) || matches(row.sg)
}

async function checkQualifyStatus(
  userId: string,
  season: number,
  raceNumber: number,
  field: QualifyField,
  officeCalls: { used: number; max: number }
): Promise<QualifyCheck> {
  // 1) Grid local da corrida (sinal positivo, custo zero).
  const gridRows = await db
    .select({ q1: qualyResults.q1, q2: qualyResults.q2, sg: qualyResults.sg })
    .from(qualyResults)
    .where(
      and(
        eq(qualyResults.user_id, userId),
        eq(qualyResults.season, season),
        eq(qualyResults.race_number, raceNumber)
      )
    )
    .limit(1)

  const grid = gridRows[0]
  if (grid) {
    const connectionRows = await db
      .select({ managerId: gproConnections.gpro_manager_id })
      .from(gproConnections)
      .where(eq(gproConnections.user_id, userId))
      .limit(1)
    const managerId = connectionRows[0]?.managerId
    if (managerId && userInQualyGrid(grid, managerId)) {
      return { status: 'qualified', source: 'local' }
    }
  }

  // 2) Cache `office` recente DA MESMA corrida (sinal positivo, custo zero).
  const cached = await getCachedGproPayload<GproOfficeResponse>(userId, 'office')
  if (
    cached &&
    Date.now() - Date.parse(cached.fetchedAt) < OFFICE_CACHE_TTL_MS &&
    Number(cached.payload.seasonNb) === season &&
    Number(cached.payload.raceNb) === raceNumber &&
    officeSaysQualified(cached.payload, field)
  ) {
    return { status: 'qualified', source: 'cache' }
  }

  // 3) Chamada fresca ao office (definitiva).
  const token = await getGproToken(userId)
  if (!token) return { status: 'unverified', source: 'none' }
  if (officeCalls.used >= officeCalls.max) {
    return { status: 'unverified', source: 'cap' }
  }

  officeCalls.used += 1
  try {
    const response = await gproRequest<GproOfficeResponse>(token, 'office')
    await cacheGproPayload(userId, 'office', response.data)

    if (officeSaysQualified(response.data, field)) {
      return { status: 'qualified', source: 'api' }
    }
    // Negativo de chamada fresca só vale se o office confirma a mesma corrida.
    if (
      Number(response.data.seasonNb) === season &&
      Number(response.data.raceNb) === raceNumber
    ) {
      return { status: 'not-qualified', source: 'api' }
    }
    return { status: 'unverified', source: 'api-race-mismatch' }
  } catch (error) {
    if (error instanceof GproAuthError) {
      await updateGproConnection(userId, { status: 'token_invalid' }).catch(() => {})
      return { status: 'unverified', source: 'token-invalid' }
    }
    console.error('[qualify-reminder] office falhou para usuário', userId, error)
    return { status: 'unverified', source: 'api-error' }
  }
}

/**
 * Aviso de qualificação pendente para o banner in-app (/qualys).
 *
 * Sem gastar cota da API do GPRO no load da página: só responde quando há
 * corrida HOJE no calendário da temporada ativa E o cache `office` do
 * usuário é recente (< 3h), DA corrida de hoje e mostra doneQ1 = 0.
 */
export async function getPendingQualifyNotice(
  userId: string
): Promise<{ raceNumber: number } | null> {
  const timeZone = process.env.NOTIFY_TIMEZONE?.trim() || 'America/Sao_Paulo'
  const today = todayInTimeZone(timeZone)

  const activeSeasonRows = await db
    .select({ id: seasons.id, number: seasons.number })
    .from(seasons)
    .where(eq(seasons.is_active, true))
    .limit(1)
  const activeSeason = activeSeasonRows[0]
  if (!activeSeason || activeSeason.number === null) return null

  const raceRows = await db
    .select({ raceNumber: seasonRaces.race_number })
    .from(seasonRaces)
    .where(
      and(
        eq(seasonRaces.season_id, activeSeason.id),
        eq(seasonRaces.race_date, today),
        isNotNull(seasonRaces.race_date)
      )
    )
    .limit(1)
  const race = raceRows[0]
  if (!race) return null

  const cached = await getCachedGproPayload<GproOfficeResponse>(userId, 'office')
  if (!cached) return null
  if (Date.now() - Date.parse(cached.fetchedAt) >= OFFICE_CACHE_TTL_MS) {
    return null
  }

  const payload = cached.payload
  if (
    Number(payload.seasonNb) !== activeSeason.number ||
    Number(payload.raceNb) !== race.raceNumber
  ) {
    return null
  }

  const q1Done = payload.doneQ1 === 1 || payload.doneQ1 === '1'
  if (q1Done) return null

  return { raceNumber: race.raceNumber }
}

type UpsertLogEntry = {
  userId: string
  season: number
  raceNumber: number
  slot: QualifySlot
  status: 'sent' | 'skipped_qualified' | 'skipped_unverified' | 'failed'
  source: string
  error?: string
}

async function upsertLog(entry: UpsertLogEntry) {
  const now = new Date().toISOString()
  await db
    .insert(notificationLogs)
    .values({
      user_id: entry.userId,
      kind: 'qualify_reminder',
      season: entry.season,
      race_number: entry.raceNumber,
      slot: entry.slot,
      status: entry.status,
      source: entry.source,
      error: entry.error ?? null,
      sent_at: now
    })
    .onConflictDoUpdate({
      target: [
        notificationLogs.user_id,
        notificationLogs.kind,
        notificationLogs.season,
        notificationLogs.race_number,
        notificationLogs.slot
      ],
      set: {
        status: entry.status,
        source: entry.source,
        error: entry.error ?? null,
        sent_at: now
      }
    })
}

export async function runQualifyReminder(slot: QualifySlot): Promise<QualifyReminderResult> {
  const timeZone = process.env.NOTIFY_TIMEZONE?.trim() || 'America/Sao_Paulo'
  const windowDays = Math.max(
    0,
    Number.parseInt(process.env.NOTIFY_WINDOW_DAYS ?? '0', 10) || 0
  )
  const maxOfficeCalls = Math.max(
    0,
    Number.parseInt(process.env.CRON_MAX_OFFICE_CALLS ?? '', 10) ||
      DEFAULT_MAX_OFFICE_CALLS
  )
  const fieldEnv = process.env.QUALIFY_CHECK_FIELD?.trim()
  const field: QualifyField =
    fieldEnv === 'doneQ2' ? 'doneQ2' : fieldEnv === 'both' ? 'both' : 'doneQ1'

  const today = todayInTimeZone(timeZone)
  const from = shiftDate(today, -windowDays)
  const to = shiftDate(today, windowDays)

  const result: QualifyReminderResult = {
    ok: true,
    slot,
    timeZone,
    today,
    window: { from, to },
    season: null,
    races: [],
    totals: {
      subscribers: 0,
      notified: 0,
      skippedQualified: 0,
      skippedUnverified: 0,
      failed: 0
    },
    officeCallsUsed: 0,
    details: []
  }

  // Temporada ativa + corridas dentro da janela.
  const activeSeasonRows = await db
    .select({ id: seasons.id, number: seasons.number })
    .from(seasons)
    .where(eq(seasons.is_active, true))
    .limit(1)
  const activeSeason = activeSeasonRows[0]
  // `seasons.number` é nullable no schema; sem número não há como deduplicar
  // nem referenciar corridas.
  if (!activeSeason || activeSeason.number === null) return result
  result.season = activeSeason.number

  const raceRows = await db
    .select({
      raceNumber: seasonRaces.race_number,
      raceDate: seasonRaces.race_date,
      trackName: tracks.name
    })
    .from(seasonRaces)
    .leftJoin(tracks, eq(seasonRaces.track_id, tracks.id))
    .where(
      and(
        eq(seasonRaces.season_id, activeSeason.id),
        isNotNull(seasonRaces.race_date),
        gte(seasonRaces.race_date, from),
        lte(seasonRaces.race_date, to)
      )
    )
    .orderBy(seasonRaces.race_number)

  result.races = raceRows.map(row => ({
    raceNumber: row.raceNumber,
    raceDate: row.raceDate,
    trackName: row.trackName
  }))
  if (raceRows.length === 0) return result

  // Usuários com ao menos um dispositivo assinado (perfis ativos).
  const subscriberRows = await db
    .selectDistinct({ userId: pushSubscriptions.user_id })
    .from(pushSubscriptions)
    .innerJoin(profiles, eq(pushSubscriptions.user_id, profiles.id))
    .where(eq(profiles.is_active, true))
  const subscriberIds = subscriberRows.map(row => row.userId)
  result.totals.subscribers = subscriberIds.length
  if (subscriberIds.length === 0) return result

  // Dedupe: já notificado neste slot → não reenvia.
  const sentRows = await db
    .select({
      userId: notificationLogs.user_id,
      raceNumber: notificationLogs.race_number
    })
    .from(notificationLogs)
    .where(
      and(
        eq(notificationLogs.kind, 'qualify_reminder'),
        eq(notificationLogs.season, activeSeason.number),
        eq(notificationLogs.slot, slot),
        eq(notificationLogs.status, 'sent')
      )
    )
  const alreadySent = new Set(
    sentRows.map(row => `${row.userId}:${row.raceNumber}`)
  )

  const officeCalls = { used: 0, max: maxOfficeCalls }

  for (const race of raceRows) {
    for (const userId of subscriberIds) {
      if (alreadySent.has(`${userId}:${race.raceNumber}`)) continue

      const check = await checkQualifyStatus(
        userId,
        activeSeason.number,
        race.raceNumber,
        field,
        officeCalls
      )

      if (check.status === 'qualified') {
        await upsertLog({
          userId,
          season: activeSeason.number,
          raceNumber: race.raceNumber,
          slot,
          status: 'skipped_qualified',
          source: check.source
        })
        result.totals.skippedQualified += 1
        result.details.push({
          userId,
          raceNumber: race.raceNumber,
          outcome: 'skipped_qualified',
          source: check.source
        })
        continue
      }

      if (check.status === 'unverified') {
        await upsertLog({
          userId,
          season: activeSeason.number,
          raceNumber: race.raceNumber,
          slot,
          status: 'skipped_unverified',
          source: check.source
        })
        result.totals.skippedUnverified += 1
        result.details.push({
          userId,
          raceNumber: race.raceNumber,
          outcome: 'skipped_unverified',
          source: check.source
        })
        continue
      }

      // not-qualified → envia o push.
      const trackLabel = race.trackName ? ` em ${race.trackName}` : ''
      const sendResult = await sendPushToUser(userId, {
        title: 'Qualificação pendente',
        body: `Corrida ${race.raceNumber}${trackLabel}: você ainda não fez a qualificação. Abra o GPRO e faça sua volta!`,
        url: '/qualys',
        tag: `qualify-${activeSeason.number}-${race.raceNumber}-${slot}`
      })

      const outcome =
        sendResult.sent > 0 ? 'sent' : sendResult.failed > 0 ? 'failed' : 'failed'
      const error =
        outcome === 'failed'
          ? sendResult.removed > 0
            ? 'assinaturas expiradas (removidas)'
            : 'falha no envio'
          : undefined

      await upsertLog({
        userId,
        season: activeSeason.number,
        raceNumber: race.raceNumber,
        slot,
        status: outcome,
        source: check.source,
        error
      })

      if (outcome === 'sent') result.totals.notified += 1
      else result.totals.failed += 1
      result.details.push({
        userId,
        raceNumber: race.raceNumber,
        outcome,
        source: check.source,
        error
      })
    }
  }

  result.officeCallsUsed = officeCalls.used
  return result
}