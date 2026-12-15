import crypto from 'node:crypto'
import nodemailer from 'nodemailer'
import { cookies } from 'next/headers'
import { and, eq, gt, isNull } from 'drizzle-orm'
import { db } from '@/db/client'
import { hashPassword, normalizeEmail, verifyPassword } from './password'
import {
  apiTokens,
  passwordResetTokens,
  profiles,
  sessions
} from '@/db/schema'

export type AuthUser = {
  id: string
  email: string
  full_name: string | null
  role: 'owner' | 'user'
  is_active: boolean
}

const SESSION_COOKIE = 'abr_session'
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000
const RESET_TTL_MS = 60 * 60 * 1000

export { hashPassword, verifyPassword, normalizeEmail } from './password'

export function hashToken(token: string) {
  return crypto.createHash('sha256').update(token).digest('hex')
}

export async function getCurrentUser(): Promise<AuthUser | null> {
  const cookieStore = await cookies()
  const token = cookieStore.get(SESSION_COOKIE)?.value
  if (!token) return null

  const now = new Date().toISOString()
  const rows = await db
    .select({
      id: profiles.id,
      email: profiles.email,
      full_name: profiles.full_name,
      role: profiles.role,
      is_active: profiles.is_active
    })
    .from(sessions)
    .innerJoin(profiles, eq(sessions.user_id, profiles.id))
    .where(and(eq(sessions.id, hashToken(token)), gt(sessions.expires_at, now)))
    .limit(1)

  const user = rows[0]
  if (!user || !user.is_active) return null
  return user
}

export async function createSession(userId: string) {
  const token = crypto.randomBytes(32).toString('base64url')
  const now = new Date()
  const expiresAt = new Date(now.getTime() + SESSION_TTL_MS)

  await db.insert(sessions).values({
    id: hashToken(token),
    user_id: userId,
    created_at: now.toISOString(),
    expires_at: expiresAt.toISOString()
  })

  const cookieStore = await cookies()
  cookieStore.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    expires: expiresAt
  })
}

export async function destroySession() {
  const cookieStore = await cookies()
  const token = cookieStore.get(SESSION_COOKIE)?.value
  if (token) {
    await db.delete(sessions).where(eq(sessions.id, hashToken(token)))
  }
  cookieStore.delete(SESSION_COOKIE)
}

export async function requireUser(): Promise<AuthUser> {
  const user = await getCurrentUser()
  if (!user) throw new Error('Não autenticado.')
  return user
}

export async function requireOwner(): Promise<AuthUser> {
  const user = await requireUser()
  if (user.role !== 'owner') {
    throw new Error('Acesso negado. Apenas owners podem acessar esta função.')
  }
  return user
}

export async function authenticate(email: string, password: string) {
  const rows = await db
    .select()
    .from(profiles)
    .where(eq(profiles.email, normalizeEmail(email)))
    .limit(1)

  const user = rows[0]
  if (!user) {
    verifyPassword(password, 'scrypt$16384$8$1$00$00')
    return { error: 'Email ou senha inválidos.' as const }
  }

  if (!verifyPassword(password, user.password_hash)) {
    return { error: 'Email ou senha inválidos.' as const }
  }

  if (!user.is_active) {
    return { error: 'Conta desativada. Entre em contato com o administrador.' as const }
  }

  return { user }
}

export async function updateOwnPassword(userId: string, password: string) {
  await db
    .update(profiles)
    .set({ password_hash: hashPassword(password) })
    .where(eq(profiles.id, userId))
}

export async function createPasswordResetToken(userId: string) {
  const rawToken = crypto.randomBytes(32).toString('base64url')
  const now = new Date()
  await db.insert(passwordResetTokens).values({
    id: hashToken(rawToken),
    user_id: userId,
    created_at: now.toISOString(),
    expires_at: new Date(now.getTime() + RESET_TTL_MS).toISOString()
  })
  return rawToken
}

function getAppBaseUrl() {
  const configured = (process.env.NEXT_PUBLIC_APP_URL ?? '').trim()
  const isLocalhost = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(configured)
  const vercelHost =
    process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL || ''

  if (vercelHost && (!configured || isLocalhost)) {
    return `https://${vercelHost}`.replace(/\/+$/, '')
  }
  return (configured || 'http://localhost:3000').replace(/\/+$/, '')
}

export function buildResetUrl(token: string) {
  const baseUrl = getAppBaseUrl()
  return `${baseUrl}/update-password?token=${encodeURIComponent(token)}`
}

export async function sendPasswordResetEmail(email: string, resetUrl: string) {
  const subject = 'Redefinição de senha — ABR-FGG'
  const html = `<p>Recebemos uma solicitação para redefinir sua senha.</p><p><a href="${resetUrl}">Definir nova senha</a></p><p>O link expira em 1 hora. Se você não solicitou, ignore este email.</p>`
  const text = `Recebemos uma solicitação para redefinir sua senha.\n\nDefina uma nova senha: ${resetUrl}\n\nO link expira em 1 hora. Se você não solicitou, ignore este email.`

  const smtpUser = process.env.SMTP_USER?.trim()
  const smtpPass = process.env.SMTP_PASS

  if (smtpUser && smtpPass) {
    const portEnv = Number(process.env.SMTP_PORT?.trim() || 465)
    const port = Number.isFinite(portEnv) && portEnv > 0 ? portEnv : 465
    const secureEnv = process.env.SMTP_SECURE?.trim().toLowerCase()
    const secure = secureEnv
      ? ['true', '1', 'yes'].includes(secureEnv)
      : port === 465

    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST?.trim() || 'smtp.gmail.com',
      port,
      secure,
      auth: { user: smtpUser, pass: smtpPass },
      connectionTimeout: 15_000,
      greetingTimeout: 15_000,
      socketTimeout: 30_000
    })

    try {
      await transporter.sendMail({
        from: process.env.EMAIL_FROM?.trim() || `ABR-FGG <${smtpUser}>`,
        to: email,
        subject,
        html,
        text
      })
      return true
    } catch (error) {
      console.error(
        `Falha ao enviar email de redefinição via SMTP: ${error instanceof Error ? error.message : 'erro desconhecido'}`
      )
      return false
    }
  }

  const apiKey = process.env.RESEND_API_KEY
  const from = process.env.EMAIL_FROM

  if (!apiKey || !from) {
    if (process.env.NODE_ENV !== 'production') {
      console.info(`[dev] Link de redefinição para ${email}: ${resetUrl}`)
    }
    return false
  }

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      from,
      to: [email],
      subject,
      html,
      text
    })
  })

  if (!response.ok) {
    console.error(`Falha ao enviar email de redefinição: HTTP ${response.status}`)
    return false
  }
  return true
}

export async function getValidResetToken(token: string) {
  const rows = await db
    .select({
      id: passwordResetTokens.id,
      user_id: passwordResetTokens.user_id
    })
    .from(passwordResetTokens)
    .where(
      and(
        eq(passwordResetTokens.id, hashToken(token)),
        isNull(passwordResetTokens.used_at),
        gt(passwordResetTokens.expires_at, new Date().toISOString())
      )
    )
    .limit(1)
  return rows[0] ?? null
}

export async function consumePasswordResetToken(token: string, newPassword: string) {
  const reset = await getValidResetToken(token)
  if (!reset) throw new Error('Link inválido ou expirado.')

  const now = new Date().toISOString()
  await db.transaction(async tx => {
    await tx
      .update(profiles)
      .set({ password_hash: hashPassword(newPassword) })
      .where(eq(profiles.id, reset.user_id))
    await tx
      .update(passwordResetTokens)
      .set({ used_at: now })
      .where(eq(passwordResetTokens.id, reset.id))
    await tx.delete(sessions).where(eq(sessions.user_id, reset.user_id))
  })

  return reset.user_id
}

export async function createApiToken(userId: string, name: string) {
  const token = `abr_${crypto.randomBytes(32).toString('base64url')}`
  await db.insert(apiTokens).values({
    id: crypto.randomUUID(),
    user_id: userId,
    name,
    token_hash: hashToken(token),
    created_at: new Date().toISOString()
  })
  return token
}

export async function getApiTokenUser(request: Request) {
  const header = request.headers.get('authorization') ?? ''
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : ''
  if (!token) return null

  const rows = await db
    .select({
      token_id: apiTokens.id,
      id: profiles.id,
      email: profiles.email,
      role: profiles.role,
      is_active: profiles.is_active
    })
    .from(apiTokens)
    .innerJoin(profiles, eq(apiTokens.user_id, profiles.id))
    .where(
      and(
        eq(apiTokens.token_hash, hashToken(token)),
        isNull(apiTokens.revoked_at)
      )
    )
    .limit(1)

  const user = rows[0]
  if (!user || !user.is_active) return null

  await db
    .update(apiTokens)
    .set({ last_used_at: new Date().toISOString() })
    .where(eq(apiTokens.id, user.token_id))

  return user
}

export async function revokeApiToken(token: string) {
  await db
    .update(apiTokens)
    .set({ revoked_at: new Date().toISOString() })
    .where(and(eq(apiTokens.token_hash, hashToken(token)), isNull(apiTokens.revoked_at)))
}

export { SESSION_COOKIE }
