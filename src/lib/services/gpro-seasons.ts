import crypto from 'node:crypto'
import { and, eq, ne, notInArray } from 'drizzle-orm'
import { db } from '@/db/client'
import { seasonRaces, seasons, tracks } from '@/db/schema'
import { cleanTrackName, matchTrack, parseCalendar } from '@/lib/gpro/calendar'
import type { GproCalendarResponse, GproTracksResponse } from '@/lib/gpro/api'

type TrackRow = { id: string; name: string; gpro_id: number | null }

async function loadTrackRows(): Promise<TrackRow[]> {
  return db.select({ id: tracks.id, name: tracks.name, gpro_id: tracks.gpro_id }).from(tracks)
}

export type TracksSyncResult = {
  updated: number
  unmatched: string[]
}

export async function syncGproTracks(payload: GproTracksResponse): Promise<TracksSyncResult> {
  const rows = await loadTrackRows()
  const unmatched: string[] = []
  let updated = 0

  for (const remote of payload.tracks ?? []) {
    const numericId = Number(remote.id)
    if (!Number.isFinite(numericId) || numericId <= 0) continue

    const match = matchTrack(rows, numericId, remote.name)
    if (!match) {
      if (remote.name) unmatched.push(remote.name)
      continue
    }

    if (match.gpro_id === numericId) continue
    if (rows.some(track => track.gpro_id === numericId && track.id !== match.id)) continue

    try {
      await db.update(tracks).set({ gpro_id: numericId }).where(eq(tracks.id, match.id))
      match.gpro_id = numericId
      updated += 1
    } catch {
      // Índice único de gpro_id pode conflitar; apenas ignora esta pista.
    }
  }

  return { updated, unmatched }
}

export type CalendarSyncResult = {
  seasonId: string | null
  races: number
  matchedTracks: number
  missingTracks: string[]
  testTrack: string | null
}

export async function syncGproCalendar(
  payload: GproCalendarResponse,
  seasonNumber: number
): Promise<CalendarSyncResult> {
  const parsed = parseCalendar(payload)
  const empty: CalendarSyncResult = {
    seasonId: null,
    races: 0,
    matchedTracks: 0,
    missingTracks: [],
    testTrack: null
  }
  if (parsed.races.length === 0) return empty

  const trackRows = await loadTrackRows()
  const now = new Date().toISOString()
  const dates = parsed.races
    .map(race => race.date)
    .filter((date): date is string => Boolean(date))
    .sort()

  const existing = await db
    .select({ id: seasons.id })
    .from(seasons)
    .where(eq(seasons.number, seasonNumber))
    .limit(1)

  const seasonId = existing[0]?.id ?? crypto.randomUUID()
  const testTrack = parsed.testTrack
    ? matchTrack(trackRows, parsed.testTrack.gpro_id, parsed.testTrack.name)
    : null

  const values = {
    name: `Temporada ${seasonNumber}`,
    test_track_id: testTrack?.id ?? null,
    is_active: true,
    start_date: dates[0] ?? null,
    end_date: dates[dates.length - 1] ?? null
  }

  if (existing[0]) {
    await db.update(seasons).set(values).where(eq(seasons.id, seasonId))
  } else {
    await db.insert(seasons).values({
      id: seasonId,
      number: seasonNumber,
      created_at: now,
      ...values
    })
  }

  await db.update(seasons).set({ is_active: false }).where(ne(seasons.id, seasonId))

  const missingTracks: string[] = []
  let matchedTracks = 0

  await db.transaction(async tx => {
    for (const race of parsed.races) {
      const track = matchTrack(trackRows, race.track_gpro_id, race.track_name)
      if (track) {
        matchedTracks += 1
      } else {
        missingTracks.push(race.track_name)
      }

      await tx
        .insert(seasonRaces)
        .values({
          id: crypto.randomUUID(),
          season_id: seasonId,
          track_id: track?.id ?? null,
          race_number: race.race_number,
          race_date: race.date
        })
        .onConflictDoUpdate({
          target: [seasonRaces.season_id, seasonRaces.race_number],
          set: {
            track_id: track?.id ?? null,
            race_date: race.date
          }
        })
    }

    const numbers = parsed.races.map(race => race.race_number)
    if (numbers.length > 0) {
      await tx
        .delete(seasonRaces)
        .where(
          and(
            eq(seasonRaces.season_id, seasonId),
            notInArray(seasonRaces.race_number, numbers)
          )
        )
    }
  })

  return {
    seasonId,
    races: parsed.races.length,
    matchedTracks,
    missingTracks,
    testTrack: testTrack ? cleanTrackName(testTrack.name) : parsed.testTrack?.name ?? null
  }
}
