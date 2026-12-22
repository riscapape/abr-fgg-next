import { desc, eq, sql } from 'drizzle-orm'
import { db } from '@/db/client'
import {
  qualyResults,
  raceReplays,
  raceTelemetry,
  standingsSnapshots,
  tracks
} from '@/db/schema'
import {
  GproApiError,
  GproAuthError,
  gproRequest,
  type GproAvailableDriver,
  type GproAvailableSponsorsResponse,
  type GproAvailDriversResponse,
  type GproAvailTDsResponse,
  type GproCalendarResponse,
  type GproCarResponse,
  type GproDriverResponse,
  type GproEconomyHistoryResponse,
  type GproManSponsorsResponse,
  type GproNegOverviewResponse,
  type GproOfficeResponse,
  type GproPracticeResponse,
  type GproQualyStatsResponse,
  type GproQualyResultsResponse,
  type GproQStandingsResponse,
  type GproRaceReplayResponse,
  type GproRaceSetupResponse,
  type GproRaceSummaryResponse,
  type GproStandingsResponse,
  type GproTDProfileResponse,
  type GproTestingResponse,
  type GproTrackProfileResponse,
  type GproTracksResponse,
  type GproTyreSuppliersResponse
} from './api'
import {
  isGproDriverUnemployed,
  isGproTDUnemployed,
  mapGproCar,
  mapGproDriver,
  mapGproPracticeLaps,
  mapGproQ1Setup,
  mapGproSetup,
  mapGproTD,
  mapGproTesting,
  mapGproWeather
} from './api-mappers'
import {
  mapRaceAnalysisTelemetry,
  type GproRaceAnalysisResponse
} from './race-analysis'
import { mapGproTrackRecords } from './api-mappers'
import {
  cacheGproPayload,
  getCachedGproPayload,
  getGproToken,
  logGproSync,
  updateGproConnection
} from '@/lib/services/gpro-connection'
import {
  deleteTDForUser,
  saveGproSnapshot,
  saveQualyResults,
  saveRaceReplay,
  saveRaceSetup,
  saveRaceTelemetry,
  saveStandingsSnapshot,
  saveTrackRecords
} from '@/lib/services/user-data'
import { syncGproCalendar, syncGproTracks } from '@/lib/services/gpro-seasons'

const MIN_QUOTA_RESERVE = 20
const TRACKS_TTL_MS = 7 * 24 * 60 * 60 * 1000
const CALENDAR_TTL_MS = 24 * 60 * 60 * 1000
// Dados "lentos" (mudam pouco entre corridas): evita re-buscar a cada sync e
// economiza a cota da API do GPRO. Ajuste aqui se quiser ser mais/agressivo.
const REPLAY_TTL_MS = 6 * 60 * 60 * 1000
const STANDINGS_TTL_MS = 6 * 60 * 60 * 1000
// Telemetria (RaceAnalysis) é por corrida concluída e não muda depois: TTL
// parecido com o do replay pra não gastar cota re-buscando a cada sync.
const TELEMETRY_TTL_MS = 6 * 60 * 60 * 1000
const QUALY_TTL_MS = 6 * 60 * 60 * 1000
const SPONSORS_TTL_MS = 12 * 60 * 60 * 1000
// Fornecedores de pneu mudam pouco entre temporadas: cache longo para economizar cota.
const TYRE_SUPPLIERS_TTL_MS = 7 * 24 * 60 * 60 * 1000
// Dados novos (fase de expansão): TTLs mais curtos para manter frescor.
const TRACK_PROFILE_TTL_MS = 24 * 60 * 60 * 1000
const RACE_SUMMARY_TTL_MS = 6 * 60 * 60 * 1000
const Q_STANDINGS_TTL_MS = 6 * 60 * 60 * 1000
const QUALIFY_STATS_TTL_MS = 6 * 60 * 60 * 1000
const ECONOMY_HISTORY_TTL_MS = 12 * 60 * 60 * 1000
const MAN_SPONSORS_TTL_MS = 12 * 60 * 60 * 1000
const AVAIL_STAFF_TTL_MS = 12 * 60 * 60 * 1000

function isFresh(iso: string | null | undefined, ttlMs: number): boolean {
  if (!iso) return false
  const time = Date.parse(iso)
  return Number.isFinite(time) && Date.now() - time < ttlMs
}

class QuotaStopError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'QuotaStopError'
  }
}

function isFatalSyncError(error: unknown): boolean {
  return (
    error instanceof QuotaStopError ||
    (error instanceof Error && error.message.startsWith('Token do GPRO'))
  )
}

export type GproSyncResult = {
  ok: boolean
  saved: string[]
  warnings: string[]
  quotaRemaining: number | null
  callsUsed: number
  syncedAt: string
  season: number | null
  race: number | null
  trackName: string | null
  partial: boolean
}

function toNum(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null
  const n = typeof value === 'number' ? value : Number(String(value).replace(',', '.').trim())
  return Number.isFinite(n) ? n : null
}

async function resolveTrackId(gproTrackId: unknown, trackName: unknown): Promise<string | null> {
  const numericId = toNum(gproTrackId)
  if (numericId !== null) {
    const rows = await db
      .select({ id: tracks.id })
      .from(tracks)
      .where(eq(tracks.gpro_id, numericId))
      .limit(1)
    if (rows[0]) return rows[0].id
  }

  const name = typeof trackName === 'string' ? trackName.trim() : ''
  if (name) {
    const rows = await db
      .select({ id: tracks.id, gpro_id: tracks.gpro_id })
      .from(tracks)
      .where(sql`lower(${tracks.name}) = lower(${name})`)
      .limit(1)

    if (rows[0]) {
      if (numericId !== null && rows[0].gpro_id == null) {
        try {
          await db.update(tracks).set({ gpro_id: numericId }).where(eq(tracks.id, rows[0].id))
        } catch {
          // Backfill do gpro_id é opcional.
        }
      }
      return rows[0].id
    }
  }

  return null
}

export async function syncUserGpro(
  userId: string,
  options: { reserve?: number; force?: boolean } = {}
): Promise<GproSyncResult> {
  const reserve = Math.max(0, options.reserve ?? MIN_QUOTA_RESERVE)
  // `force` = sync disparado explicitamente pelo usuário (ex.: botão "Sincronizar
  // tudo"): ignora o TTL dos dados rápidos (replay, classificação, classificatório
  // e patrocínios) para sempre re-buscar. Dados lentos (calendário, pistas,
  // fornecedores de pneu) mantêm o TTL para economizar cota.
  const force = options.force ?? false
  let token: string | null = null
  try {
    token = await getGproToken(userId)
  } catch (error) {
    throw new Error(
      `Não foi possível ler seu token do GPRO (${error instanceof Error ? error.message : 'erro desconhecido'}). Reconecte sua conta em Minha conta.`
    )
  }
  if (!token) {
    throw new Error('Conecte sua conta do GPRO primeiro.')
  }

  const syncedAt = new Date().toISOString()
  let quota: number | null = null
  let callsUsed = 0
  const saved: string[] = []
  const warnings: string[] = []
  let partial = false
  let season: number | null = null
  let race: number | null = null
  let trackName: string | null = null

  const call = async <T>(endpoint: string): Promise<{ data: T; quota: number | null }> => {
    if (quota !== null && quota <= reserve) {
      throw new QuotaStopError(
        `Cota da API do GPRO próxima do limite (${quota} restantes). Atualização interrompida para preservar a reserva.`
      )
    }

    const startedAt = Date.now()
    try {
      const result = await gproRequest<T>(token, endpoint)
      callsUsed += 1
      if (result.quotaRemaining !== null) quota = result.quotaRemaining
      await logGproSync({
        userId,
        endpoint,
        httpStatus: 200,
        quotaRemaining: result.quotaRemaining,
        durationMs: Date.now() - startedAt,
        ok: true
      })
      return { data: result.data, quota: result.quotaRemaining }
    } catch (error) {
      if (error instanceof GproAuthError) {
        await logGproSync({
          userId,
          endpoint,
          httpStatus: 401,
          durationMs: Date.now() - startedAt,
          ok: false,
          error: error.message
        })
        await updateGproConnection(userId, {
          status: 'token_invalid',
          lastError: error.message,
          lastQuotaRemaining: quota
        }).catch(() => {})
        throw new Error(
          'Token do GPRO inválido ou expirado. Gere um novo token em app.gpro.net/apiaccess e reconecte.'
        )
      }

      await logGproSync({
        userId,
        endpoint,
        httpStatus: error instanceof GproApiError ? error.status : null,
        durationMs: Date.now() - startedAt,
        ok: false,
        error: error instanceof Error ? error.message : 'erro desconhecido'
      })
      throw error
    }
  }

  const ensureFreshCache = async <T>(
    endpointKey: string,
    ttlMs: number,
    endpoint: string,
    scope: { season?: number; raceNumber?: number } = {}
  ): Promise<{ data: T; quota: number | null } | null> => {
    if (!force) {
      const cached = await getCachedGproPayload<T>(userId, endpointKey, scope).catch(() => null)
      if (cached && Date.now() - Date.parse(cached.fetchedAt) < ttlMs) {
        return { data: cached.payload, quota: null }
      }
    }
    const response = await call<T>(endpoint)
    await cacheGproPayload(userId, endpointKey, response.data, scope).catch(() => {})
    return { data: response.data, quota: response.quota }
  }

  const ensureTracksSeeded = async () => {
    const rows = await db.select({ id: tracks.id, gpro_id: tracks.gpro_id }).from(tracks)
    if (rows.length === 0 || rows.every(row => row.gpro_id !== null)) return

    const cached = await getCachedGproPayload<GproTracksResponse>(userId, 'tracks').catch(
      () => null
    )
    const cacheFresh = cached && Date.now() - Date.parse(cached.fetchedAt) < TRACKS_TTL_MS

    let data: GproTracksResponse
    if (cacheFresh && cached) {
      data = cached.payload
    } else {
      const response = await call<GproTracksResponse>('Tracks')
      data = response.data
      await cacheGproPayload(userId, 'tracks', data).catch(() => {})
    }

    const result = await syncGproTracks(data)
    if (result.updated > 0) {
      warnings.push(`${result.updated} pista(s) vinculada(s) ao GPRO.`)
    }
  }

  const syncCalendarForSeason = async (seasonNumber: number | null) => {
    if (!seasonNumber) return false

    const cached = await getCachedGproPayload<{ season: number; data: GproCalendarResponse }>(
      userId,
      'calendar'
    ).catch(() => null)

    const cacheFresh =
      cached?.payload?.season === seasonNumber &&
      Date.now() - Date.parse(cached.fetchedAt) < CALENDAR_TTL_MS

    let data: GproCalendarResponse | null = cacheFresh ? cached!.payload.data : null
    if (!data) {
      const response = await call<GproCalendarResponse>('Calendar')
      data = response.data
      await cacheGproPayload(userId, 'calendar', {
        season: seasonNumber,
        data
      }).catch(() => {})
    }

    const result = await syncGproCalendar(data, seasonNumber)
    if (result.races === 0) {
      warnings.push('Calendário do GPRO sem corridas para importar.')
      return false
    }
    if (result.missingTracks.length > 0) {
      warnings.push(`Pistas não cadastradas: ${result.missingTracks.join(', ')}.`)
    }
    return true
  }

  // Fornecedores de pneu (nome a partir do tyreSupplierId do office).
  // Cache por temporada com TTL longo: a lista muda pouco entre corridas.
  const ensureTyreSuppliers = async (seasonNumber: number | null) => {
    if (!seasonNumber) return

    const cached = await getCachedGproPayload<GproTyreSuppliersResponse>(
      userId,
      'tyre_suppliers',
      { season: seasonNumber }
    ).catch(() => null)

    const cacheFresh =
      cached && Date.now() - Date.parse(cached.fetchedAt) < TYRE_SUPPLIERS_TTL_MS
    if (cacheFresh) return

    try {
      const response = await call<GproTyreSuppliersResponse>('TyreSuppliers')
      await cacheGproPayload(userId, 'tyre_suppliers', response.data, {
        season: seasonNumber
      })
    } catch (error) {
      if (isFatalSyncError(error)) throw error
      warnings.push(
        `Fornecedores de pneu não coletados: ${error instanceof Error ? error.message : 'erro desconhecido'}`
      )
    }
  }

  let snapshotCar: Record<string, unknown> | null = null
  let snapshotDriver: Record<string, unknown> | null = null
  let snapshotTD: Record<string, unknown> | null = null
  const raceInput: Record<string, unknown> = {}
  let hardError: unknown = null

  try {
    const office = await call<GproOfficeResponse>('office')
    await cacheGproPayload(userId, 'office', office.data).catch(() => {})

    season = toNum(office.data.seasonNb)
    race = toNum(office.data.raceNb)
    trackName = office.data.trackName ? String(office.data.trackName) : null
    const endOfSeason = toNum(office.data.endOfSeason) === 1

    const trackId = await resolveTrackId(office.data.trackId, trackName)
    if (trackId) {
      raceInput.track_id = trackId
    } else if (office.data.trackId != null || trackName) {
      warnings.push(`Pista "${trackName ?? office.data.trackId}" não encontrada no cadastro local.`)
    }

    try {
      await ensureTracksSeeded()
      if (await syncCalendarForSeason(season)) saved.push('calendário')
    } catch (error) {
      if (isFatalSyncError(error)) throw error
      warnings.push(
        `Calendário não atualizado: ${error instanceof Error ? error.message : 'erro desconhecido'}`
      )
    }

    await ensureTyreSuppliers(season)

    try {
      const carRes = await call<GproCarResponse>('UpdateCar')
      await cacheGproPayload(userId, 'car', carRes.data).catch(() => {})

      const mappedCar = mapGproCar(carRes.data)
      if (Object.keys(mappedCar.car).length > 0) snapshotCar = mappedCar.car
      if (mappedCar.pha.p !== null) raceInput.pha_p = mappedCar.pha.p
      if (mappedCar.pha.h !== null) raceInput.pha_h = mappedCar.pha.h
      if (mappedCar.pha.a !== null) raceInput.pha_a = mappedCar.pha.a
    } catch (error) {
      if (isFatalSyncError(error)) throw error
      warnings.push(
        `Carro não coletado: ${error instanceof Error ? error.message : 'erro desconhecido'}`
      )
    }

    try {
      const driverRes = await call<GproDriverResponse>('DriProfile')
      await cacheGproPayload(userId, 'driver', driverRes.data).catch(() => {})

      if (isGproDriverUnemployed(driverRes.data)) {
        warnings.push('Nenhum piloto sob contrato no GPRO neste momento.')
      } else {
        const mappedDriver = mapGproDriver(driverRes.data)
        if (Object.keys(mappedDriver).length > 0) snapshotDriver = mappedDriver
      }
    } catch (error) {
      if (isFatalSyncError(error)) throw error
      warnings.push(
        `Piloto não coletado: ${error instanceof Error ? error.message : 'erro desconhecido'}`
      )
    }

    // Diretor técnico (DT) sob contrato — os atributos de P&D alimentam o cálculo
    // de ZS por peça no planner de treinos. Só chama TDProfile quando o office
    // indica que há DT (economiza cota); sem DT, limpa o registro antigo.
    const tdNameRaw = String(office.data.tdName ?? '').trim()
    const tdIdRaw = String(office.data.tdId ?? '').trim()
    const officeHasTD =
      tdIdRaw !== '' && tdNameRaw !== '' && !/unknown technical director/i.test(tdNameRaw)

    if (officeHasTD) {
      try {
        const tdRes = await call<GproTDProfileResponse>('TDProfile')
        await cacheGproPayload(userId, 'td_profile', tdRes.data).catch(() => {})

        if (isGproTDUnemployed(tdRes.data)) {
          // Office indicou DT mas o perfil diz o contrário — limpa por segurança.
          await deleteTDForUser(userId).catch(() => {})
        } else {
          const mappedTD = mapGproTD(tdRes.data)
          if (Object.keys(mappedTD).length > 0) snapshotTD = mappedTD
        }
      } catch (error) {
        if (isFatalSyncError(error)) throw error
        warnings.push(
          `Diretor técnico não coletado: ${error instanceof Error ? error.message : 'erro desconhecido'}`
        )
      }
    } else {
      // Sem DT no office: remove eventual registro antigo (idempotente).
      await deleteTDForUser(userId).catch(() => {})
    }

    // Replay da última corrida concluída (independe do fim de temporada).
    // Pula a busca se já coletamos há pouco (TTL) — economiza cota.
    try {
      const [lastReplay] = await db
        .select({ collected_at: raceReplays.collected_at })
        .from(raceReplays)
        .where(eq(raceReplays.user_id, userId))
        .orderBy(desc(raceReplays.collected_at))
        .limit(1)

      if (force || !isFresh(lastReplay?.collected_at, REPLAY_TTL_MS)) {
        const replayRes = await call<GproRaceReplayResponse>('RaceReplay')
        const replaySeason = toNum(replayRes.data.seasonNb)
        const replayRace = toNum(replayRes.data.raceNb)
        const replayData = replayRes.data.replayData

        if (
          replaySeason !== null &&
          replayRace !== null &&
          Array.isArray(replayData) &&
          replayData.length > 0
        ) {
          await saveRaceReplay(userId, replaySeason, replayRace, {
            laps: replayData,
            weather: replayRes.data.weather,
            blocking: replayRes.data.blockingData,
            isLive: toNum(replayRes.data.live) === 1,
            groupName: replayRes.data.group ?? null,
            trackId: null
          })
          saved.push('replay')
        }
      }
    } catch (error) {
      if (isFatalSyncError(error)) throw error
      warnings.push(
        `Replay da corrida não coletado: ${error instanceof Error ? error.message : 'erro desconhecido'}`
      )
    }

    // Telemetria da última corrida concluída (endpoint RaceAnalysis) — é a fonte
    // da tela /telemetrias. Pula se já coletamos há pouco (TTL) — economiza cota.
    try {
      const [lastTelemetry] = await db
        .select({ collected_at: raceTelemetry.collected_at })
        .from(raceTelemetry)
        .where(eq(raceTelemetry.user_id, userId))
        .orderBy(desc(raceTelemetry.collected_at))
        .limit(1)

      if (force || !isFresh(lastTelemetry?.collected_at, TELEMETRY_TTL_MS)) {
        const analysisRes = await call<GproRaceAnalysisResponse>('RaceAnalysis')
        const telemetry = mapRaceAnalysisTelemetry(analysisRes.data)
        if (telemetry) {
          await saveRaceTelemetry(userId, telemetry)
          saved.push('telemetria')
        }
      }
    } catch (error) {
      if (isFatalSyncError(error)) throw error
      warnings.push(
        `Telemetria da corrida não coletada: ${error instanceof Error ? error.message : 'erro desconhecido'}`
      )
    }

    // Classificação do grupo (independe do fim de temporada).
    // Pula a busca se já coletamos há pouco (TTL) — economiza cota.
    try {
      const [lastStandings] = await db
        .select({ collected_at: standingsSnapshots.collected_at })
        .from(standingsSnapshots)
        .where(eq(standingsSnapshots.user_id, userId))
        .orderBy(desc(standingsSnapshots.collected_at))
        .limit(1)

      if (force || !isFresh(lastStandings?.collected_at, STANDINGS_TTL_MS)) {
        const standingsRes = await call<GproStandingsResponse>('Standings')
        const managers = standingsRes.data.managers
        const groupName = standingsRes.data.group?.trim()

        if (season !== null && Array.isArray(managers) && managers.length > 0) {
          await saveStandingsSnapshot(userId, season, groupName || '—', managers)
          saved.push('classificação')
        }
      }
    } catch (error) {
      if (isFatalSyncError(error)) throw error
      warnings.push(
        `Classificação do grupo não coletada: ${error instanceof Error ? error.message : 'erro desconhecido'}`
      )
    }

    // Patrocínios: visão geral (espaços do carro + negociações) e disponíveis no grupo.
    // Pula a busca se já coletamos há pouco (TTL) — economiza cota.
    try {
      const cachedNeg = await getCachedGproPayload(userId, 'neg_overview').catch(() => null)
      if (force || !isFresh(cachedNeg?.fetchedAt, SPONSORS_TTL_MS)) {
        const negRes = await call<GproNegOverviewResponse>('NegOverview')
        await cacheGproPayload(userId, 'neg_overview', negRes.data).catch(() => {})
        saved.push('patrocínios')
      }
    } catch (error) {
      if (isFatalSyncError(error)) throw error
      warnings.push(
        `Patrocínios não coletados: ${error instanceof Error ? error.message : 'erro desconhecido'}`
      )
    }

    try {
      const cachedAvail = await getCachedGproPayload(userId, 'avail_sponsors').catch(() => null)
      if (force || !isFresh(cachedAvail?.fetchedAt, SPONSORS_TTL_MS)) {
        const availRes = await call<GproAvailableSponsorsResponse>('AvailSponsors')
        await cacheGproPayload(userId, 'avail_sponsors', availRes.data).catch(() => {})
      }
    } catch (error) {
      if (isFatalSyncError(error)) throw error
      warnings.push(
        `Patrocinadores disponíveis não coletados: ${error instanceof Error ? error.message : 'erro desconhecido'}`
      )
    }

    // Classificatório da última corrida (Q1/Q2/grid). Pula se já coletado há pouco (TTL).
    try {
      const [lastQualy] = await db
        .select({ collected_at: qualyResults.collected_at })
        .from(qualyResults)
        .where(eq(qualyResults.user_id, userId))
        .orderBy(desc(qualyResults.collected_at))
        .limit(1)

      if (force || !isFresh(lastQualy?.collected_at, QUALY_TTL_MS)) {
        const qualyRes = await call<GproQualyResultsResponse>('QualifyResults')
        const qualySeason = toNum(qualyRes.data.season)
        const qualyRace = toNum(qualyRes.data.race)

        if (qualySeason !== null && qualyRace !== null) {
          const qualyTrackId = await resolveTrackId(
            qualyRes.data.trackId,
            qualyRes.data.trackName
          )
          await saveQualyResults(
            userId,
            qualySeason,
            qualyRace,
            qualyRes.data.group?.trim() || null,
            qualyTrackId,
            {
              q1: qualyRes.data.q1Data,
              q2: qualyRes.data.q2Data,
              sg: qualyRes.data.sgData
            }
          )
          saved.push('classificatório')
        }
      }
    } catch (error) {
      if (isFatalSyncError(error)) throw error
      warnings.push(
        `Classificatório não coletado: ${error instanceof Error ? error.message : 'erro desconhecido'}`
      )
    }

    // ===== Expansão: TrackProfile, RaceSummary, QStandings, QualifyStats,
    // EconomyHistory, ManSponsors, AvailDrivers, AvailTDs (TTL cacheado) =====
    try {
      const trackProfile = await ensureFreshCache<GproTrackProfileResponse>(
        'track_profile',
        TRACK_PROFILE_TTL_MS,
        'TrackProfile'
      )
      if (trackProfile?.data) {
        saved.push('recordes da pista')
        const localTrackId = await resolveTrackId(
          office.data?.trackId,
          office.data?.trackName
        )
        if (localTrackId) {
          const records = mapGproTrackRecords(trackProfile.data)
          if (records.length > 0) {
            await saveTrackRecords(localTrackId, records).catch(() => {})
          }
        }
      }
    } catch (error) {
      if (isFatalSyncError(error)) throw error
      warnings.push(
        `Perfil da pista não coletado: ${error instanceof Error ? error.message : 'erro desconhecido'}`
      )
    }

    try {
      const summaryCache = await ensureFreshCache<GproRaceSummaryResponse>(
        'race_summary',
        RACE_SUMMARY_TTL_MS,
        'RaceSummary'
      )
      if (summaryCache?.data?.managers?.length) saved.push('resumo da corrida')
    } catch (error) {
      if (isFatalSyncError(error)) throw error
      warnings.push(
        `Resumo da corrida não coletado: ${error instanceof Error ? error.message : 'erro desconhecido'}`
      )
    }

    try {
      await ensureFreshCache<GproQStandingsResponse>(
        'q_standings',
        Q_STANDINGS_TTL_MS,
        'QStandings?part=SG'
      )
      saved.push('classificação de qualy')
    } catch (error) {
      if (isFatalSyncError(error)) throw error
      warnings.push(
        `Classificação de qualy não coletada: ${error instanceof Error ? error.message : 'erro desconhecido'}`
      )
    }

    try {
      await ensureFreshCache<GproQualyStatsResponse>(
        'qualify_stats',
        QUALIFY_STATS_TTL_MS,
        'QualifyStats'
      )
    } catch (error) {
      if (isFatalSyncError(error)) throw error
      warnings.push(
        `Estatísticas de qualy não coletadas: ${error instanceof Error ? error.message : 'erro desconhecido'}`
      )
    }

    try {
      const eco = await ensureFreshCache<GproEconomyHistoryResponse>(
        'economy_history',
        ECONOMY_HISTORY_TTL_MS,
        'EconomyHistory?show=table'
      )
      if (eco?.data?.data?.length) saved.push('histórico econômico')
    } catch (error) {
      if (isFatalSyncError(error)) throw error
      warnings.push(
        `Histórico econômico não coletado: ${error instanceof Error ? error.message : 'erro desconhecido'}`
      )
    }

    try {
      const man = await ensureFreshCache<GproManSponsorsResponse>(
        'man_sponsors',
        MAN_SPONSORS_TTL_MS,
        'ManSponsors'
      )
      if (man?.data?.data?.length) saved.push('patrocinadores do grupo')
    } catch (error) {
      if (isFatalSyncError(error)) throw error
      warnings.push(
        `Patrocinadores do grupo não coletados: ${error instanceof Error ? error.message : 'erro desconhecido'}`
      )
    }

    try {
      await ensureFreshCache<GproAvailDriversResponse>(
        'avail_drivers',
        AVAIL_STAFF_TTL_MS,
        'AvailDrivers'
      )
      await ensureFreshCache<GproAvailTDsResponse>(
        'avail_tds',
        AVAIL_STAFF_TTL_MS,
        'AvailTDs'
      )
      saved.push('mercado oficial')
    } catch (error) {
      if (isFatalSyncError(error)) throw error
      warnings.push(
        `Mercado oficial não coletado: ${error instanceof Error ? error.message : 'erro desconhecido'}`
      )
    }

    if (endOfSeason) {
      warnings.push('Fim de temporada: dados da próxima corrida não foram coletados.')
    } else {
      try {
        const practiceRes = await call<GproPracticeResponse>('Practice')
        await cacheGproPayload(userId, 'practice', practiceRes.data).catch(() => {})
        Object.assign(raceInput, mapGproWeather(practiceRes.data))
        raceInput.practice_laps = mapGproPracticeLaps(practiceRes.data.lapsDone)
        raceInput.q1_setup = mapGproQ1Setup(practiceRes.data.q1LapData)

        if (!raceInput.track_id && (practiceRes.data.trackId != null || practiceRes.data.trackName)) {
          const practiceTrackId = await resolveTrackId(
            practiceRes.data.trackId,
            practiceRes.data.trackName
          )
          if (practiceTrackId) raceInput.track_id = practiceTrackId
        }
      } catch (error) {
        if (isFatalSyncError(error)) throw error
        warnings.push(
          `Treino/Qualy não coletados: ${error instanceof Error ? error.message : 'erro desconhecido'}`
        )
      }

      try {
        const testingRes = await call<GproTestingResponse>('Testing')
        await cacheGproPayload(userId, 'testing', testingRes.data).catch(() => {})
        Object.assign(raceInput, mapGproTesting(testingRes.data))
      } catch (error) {
        if (isFatalSyncError(error)) throw error
        warnings.push(
          `Teste não coletado: ${error instanceof Error ? error.message : 'erro desconhecido'}`
        )
      }

      try {
        const setupRes = await call<GproRaceSetupResponse>('RaceSetup')
        await cacheGproPayload(
          userId,
          'race_setup',
          setupRes.data,
          { season: season ?? 0, raceNumber: race ?? 0 }
        ).catch(() => {})

        if (season !== null && race !== null) {
          const setupTrackId =
            typeof raceInput.track_id === 'string' ? raceInput.track_id : null
          await saveRaceSetup(
            userId,
            season,
            race,
            mapGproSetup(setupRes.data),
            setupTrackId,
            setupRes.data as Record<string, unknown>
          )
          saved.push('setup')
        }
      } catch (error) {
        if (isFatalSyncError(error)) throw error
        warnings.push(
          `Setup da corrida não coletado: ${error instanceof Error ? error.message : 'erro desconhecido'}`
        )
      }
    }
  } catch (error) {
    if (error instanceof QuotaStopError) {
      partial = true
      warnings.push(error.message)
    } else {
      hardError = error
    }
  }

  if (snapshotCar || snapshotDriver || snapshotTD || Object.keys(raceInput).length > 0) {
    try {
      const snapshot = await saveGproSnapshot(userId, {
        car: snapshotCar,
        driver: snapshotDriver,
        td: snapshotTD,
        race: raceInput
      })
      saved.push(...snapshot.saved)
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Erro desconhecido ao salvar os dados.'
      if (hardError) {
        warnings.push(`Falha ao salvar dados parciais: ${message}`)
      } else {
        hardError = error
      }
    }
  }

  if (hardError) {
    const message =
      hardError instanceof Error
        ? hardError.message
        : 'Erro desconhecido ao atualizar os dados do GPRO.'
    if (!message.startsWith('Token do GPRO')) {
      await updateGproConnection(userId, {
        status: 'error',
        lastError: message,
        lastQuotaRemaining: quota
      }).catch(() => {})
    }
    throw hardError
  }

  await updateGproConnection(userId, {
    status: 'ok',
    lastSyncAt: syncedAt,
    lastQuotaRemaining: quota,
    lastError: null
  }).catch(() => {})

  return {
    ok: true,
    saved,
    warnings,
    quotaRemaining: quota,
    callsUsed,
    syncedAt,
    season,
    race,
    trackName,
    partial
  }
}
