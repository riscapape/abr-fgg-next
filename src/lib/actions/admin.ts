'use server'

import crypto from 'node:crypto'
import { revalidatePath } from 'next/cache'
import { desc, eq, ne } from 'drizzle-orm'
import { db } from '@/db/client'
import {
  apiTokens,
  cars,
  drivers,
  passwordResetTokens,
  profiles,
  raceData,
  raceTelemetry,
  seasonPlanRaces,
  seasonRaces,
  seasons,
  sessions
} from '@/db/schema'
import {
  buildResetUrl,
  createPasswordResetToken,
  hashPassword,
  normalizeEmail,
  requireOwner,
  sendPasswordResetEmail
} from '@/lib/auth'
import { computeRaceDates, toISODate } from '@/lib/gpro/season'

export async function listUsers() {
  await requireOwner()
  return db
    .select({
      id: profiles.id,
      full_name: profiles.full_name,
      email: profiles.email,
      role: profiles.role,
      is_active: profiles.is_active,
      created_at: profiles.created_at
    })
    .from(profiles)
    .orderBy(desc(profiles.created_at))
}

export async function createUser(formData: FormData) {
  await requireOwner()

  const fullName = String(formData.get('full_name') || '').trim()
  const email = normalizeEmail(String(formData.get('email') || ''))
  const password = String(formData.get('password') || '').trim()

  if (!fullName || !email || !password) throw new Error('Todos os campos são obrigatórios.')
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Email inválido.')
  if (password.length < 8) throw new Error('A senha deve ter pelo menos 8 caracteres.')

  const existing = await db.select({ id: profiles.id }).from(profiles).where(eq(profiles.email, email)).limit(1)
  if (existing[0]) throw new Error('Já existe um usuário com este email.')

  await db.insert(profiles).values({
    id: crypto.randomUUID(),
    email,
    password_hash: hashPassword(password),
    full_name: fullName,
    role: 'user',
    created_at: new Date().toISOString(),
    is_active: true
  })

  revalidatePath('/admin/users')
}

export async function updateUserRole(userId: string, newRole: 'owner' | 'user') {
  const currentUser = await requireOwner()
  if (currentUser.id === userId && newRole === 'user') {
    throw new Error('Você não pode remover sua própria permissão de owner.')
  }
  if (newRole !== 'owner' && newRole !== 'user') throw new Error('Permissão inválida.')

  await db.update(profiles).set({ role: newRole }).where(eq(profiles.id, userId))
  revalidatePath('/admin/users')
}

export async function resetUserPassword(userId: string) {
  await requireOwner()

  const rows = await db.select().from(profiles).where(eq(profiles.id, userId)).limit(1)
  const user = rows[0]
  if (!user) throw new Error('Usuário não encontrado.')

  const token = await createPasswordResetToken(user.id)
  const resetUrl = buildResetUrl(token)
  const delivered = await sendPasswordResetEmail(user.email, resetUrl)

  return { delivered, resetUrl }
}

export async function deleteUser(userId: string) {
  const currentUser = await requireOwner()
  if (currentUser.id === userId) throw new Error('Você não pode deletar sua própria conta.')

  await db.transaction(async tx => {
    await tx.delete(raceTelemetry).where(eq(raceTelemetry.user_id, userId))
    await tx.delete(seasonPlanRaces).where(eq(seasonPlanRaces.user_id, userId))
    await tx.delete(cars).where(eq(cars.user_id, userId))
    await tx.delete(drivers).where(eq(drivers.user_id, userId))
    await tx.delete(raceData).where(eq(raceData.user_id, userId))
    await tx.delete(apiTokens).where(eq(apiTokens.user_id, userId))
    await tx.delete(sessions).where(eq(sessions.user_id, userId))
    await tx.delete(passwordResetTokens).where(eq(passwordResetTokens.user_id, userId))
    await tx.delete(profiles).where(eq(profiles.id, userId))
  })

  revalidatePath('/admin/users')
}

export async function setUserActive(userId: string, isActive: boolean) {
  const currentUser = await requireOwner()
  if (currentUser.id === userId) throw new Error('Você não pode desativar sua própria conta.')

  await db.update(profiles).set({ is_active: isActive }).where(eq(profiles.id, userId))
  if (!isActive) {
    await db.delete(sessions).where(eq(sessions.user_id, userId))
    await db.delete(apiTokens).where(eq(apiTokens.user_id, userId))
  }
  revalidatePath('/admin/users')
}

export async function createSeason(formData: FormData) {
  await requireOwner()

  const number = Number(formData.get('number'))
  const startDate = String(formData.get('start_date') || '')
  const testTrackId = String(formData.get('test_track_id') || '')
  const activate = formData.get('activate') === 'on'

  if (!number || number < 1) throw new Error('Número da temporada inválido.')
  if (!startDate) throw new Error('Informe a data da 1ª corrida.')
  if (!testTrackId) throw new Error('Selecione a pista de testes.')

  const races: string[] = []
  for (let i = 1; i <= 17; i++) {
    const trackId = String(formData.get(`race_${i}`) || '')
    if (!trackId) throw new Error(`Selecione a pista da corrida ${i}.`)
    races.push(trackId)
  }

  const dates = computeRaceDates(startDate, 17)
  if (dates.length !== 17) throw new Error('Data inicial inválida.')

  const existing = await db.select({ id: seasons.id }).from(seasons).where(eq(seasons.number, number)).limit(1)
  if (existing[0]) throw new Error(`A temporada ${number} já existe.`)

  const seasonId = crypto.randomUUID()
  await db.transaction(async tx => {
    await tx.insert(seasons).values({
      id: seasonId,
      number,
      name: `Temporada ${number}`,
      test_track_id: testTrackId,
      start_date: startDate,
      end_date: toISODate(dates[16]),
      is_active: activate,
      created_at: new Date().toISOString()
    })

    await tx.insert(seasonRaces).values(
      races.map((trackId, index) => ({
        id: crypto.randomUUID(),
        season_id: seasonId,
        track_id: trackId,
        race_number: index + 1,
        race_date: toISODate(dates[index])
      }))
    )

    if (activate) {
      await tx.update(seasons).set({ is_active: false }).where(ne(seasons.id, seasonId))
    }
  })

  revalidatePath('/admin/seasons')
  revalidatePath('/dados')
  revalidatePath('/dashboard')
}
