'use server'

import { revalidatePath } from 'next/cache'
import { eq } from 'drizzle-orm'
import { db } from '@/db/client'
import { profiles } from '@/db/schema'
import {
  authenticate,
  buildResetUrl,
  consumePasswordResetToken,
  createPasswordResetToken,
  createSession,
  destroySession,
  normalizeEmail,
  requireUser,
  sendPasswordResetEmail,
  updateOwnPassword
} from '@/lib/auth'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export async function loginUser(email: string, password: string) {
  const result = await authenticate(email, password)
  if ('error' in result) return { error: result.error ?? 'Email ou senha inválidos.' }

  await createSession(result.user.id)
  revalidatePath('/', 'layout')
  return { error: null }
}

export async function logoutUser() {
  await destroySession()
  revalidatePath('/', 'layout')
}

export async function updateProfileName(fullName: string) {
  const user = await requireUser()
  const name = fullName.trim()
  if (!name) throw new Error('Informe o nome.')

  await db.update(profiles).set({ full_name: name }).where(eq(profiles.id, user.id))
  revalidatePath('/', 'layout')
}

export async function updateProfileEmail(email: string) {
  const user = await requireUser()
  const normalized = normalizeEmail(email)
  if (!EMAIL_RE.test(normalized)) throw new Error('Email inválido.')

  try {
    await db.update(profiles).set({ email: normalized }).where(eq(profiles.id, user.id))
  } catch (error) {
    if (error instanceof Error && /unique/i.test(error.message)) {
      throw new Error('Este email já está em uso.')
    }
    throw error
  }
  revalidatePath('/', 'layout')
}

export async function changePassword(password: string) {
  const user = await requireUser()
  if (password.length < 8) throw new Error('A senha deve ter pelo menos 8 caracteres.')

  await updateOwnPassword(user.id, password)
  revalidatePath('/account/profile')
}

export async function requestPasswordReset(email: string) {
  const normalized = normalizeEmail(email)
  const rows = await db.select().from(profiles).where(eq(profiles.email, normalized)).limit(1)
  const user = rows[0]

  if (user?.is_active) {
    const token = await createPasswordResetToken(user.id)
    const resetUrl = buildResetUrl(token)
    await sendPasswordResetEmail(user.email, resetUrl)
  }

  return { ok: true }
}

export async function resetPasswordWithToken(token: string, password: string) {
  if (password.length < 8) return { error: 'A senha deve ter pelo menos 8 caracteres.' }
  try {
    const userId = await consumePasswordResetToken(token, password)
    await createSession(userId)
    revalidatePath('/', 'layout')
    return { error: null }
  } catch (error) {
    return { error: error instanceof Error ? error.message : 'Link inválido ou expirado.' }
  }
}
