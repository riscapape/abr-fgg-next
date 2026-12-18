import {
  sendNotification,
  setVapidDetails,
  type PushSubscription
} from 'web-push'
import { and, eq } from 'drizzle-orm'
import { db } from '@/db/client'
import { pushSubscriptions, type PushSubscriptionRow } from '@/db/schema'

/**
 * Envio de Web Push (Web Push API via push services dos browsers: FCM,
 * Mozilla, Apple). Requer chaves VAPID no ambiente:
 *  - NEXT_PUBLIC_VAPID_PUBLIC_KEY (exposta ao cliente para assinar)
 *  - VAPID_PRIVATE_KEY (apenas servidor)
 *  - VAPID_SUBJECT (mailto ou URL; fallback: NEXT_PUBLIC_APP_URL)
 */

export type PushPayload = {
  title: string
  body?: string
  url?: string
  tag?: string
  icon?: string
}

let vapidConfigured = false

function ensureVapidConfigured(): boolean {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY
  const privateKey = process.env.VAPID_PRIVATE_KEY
  if (!publicKey || !privateKey) return false

  if (!vapidConfigured) {
    setVapidDetails(
      process.env.VAPID_SUBJECT?.trim() ||
        process.env.NEXT_PUBLIC_APP_URL?.trim() ||
        'mailto:contato@abr-fgg.local',
      publicKey,
      privateKey
    )
    vapidConfigured = true
  }
  return true
}

/** true quando as chaves VAPID estão configuradas (push disponível). */
export function isPushConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY
  )
}

export async function getUserSubscriptions(
  userId: string
): Promise<PushSubscriptionRow[]> {
  const rows = await db
    .select({
      endpoint: pushSubscriptions.endpoint,
      p256dh: pushSubscriptions.p256dh,
      auth: pushSubscriptions.auth
    })
    .from(pushSubscriptions)
    .where(eq(pushSubscriptions.user_id, userId))
  return rows.map(row => ({
    endpoint: row.endpoint,
    keys: { p256dh: row.p256dh, auth: row.auth }
  }))
}

export type PushSendResult = 'sent' | 'removed' | 'failed'

/**
 * Envia para uma assinatura. Assinaturas mortas (push service responde
 * 404/410) são removidas do banco automaticamente.
 */
export async function sendPush(
  subscription: PushSubscriptionRow,
  payload: PushPayload
): Promise<PushSendResult> {
  if (!ensureVapidConfigured()) return 'failed'

  try {
    await sendNotification(subscription as PushSubscription, JSON.stringify(payload))
    return 'sent'
  } catch (error) {
    const statusCode = (error as { statusCode?: number }).statusCode
    if (statusCode === 404 || statusCode === 410) {
      await db
        .delete(pushSubscriptions)
        .where(eq(pushSubscriptions.endpoint, subscription.endpoint))
      return 'removed'
    }
    console.error('[push] Falha ao enviar notificação:', error)
    return 'failed'
  }
}

/** Envia para todos os dispositivos do usuário. */
export async function sendPushToUser(
  userId: string,
  payload: PushPayload
): Promise<{ sent: number; removed: number; failed: number }> {
  const subscriptions = await getUserSubscriptions(userId)
  const result = { sent: 0, removed: 0, failed: 0 }

  for (const subscription of subscriptions) {
    const outcome = await sendPush(subscription, payload)
    result[outcome] += 1
  }

  return result
}

/** Remove a assinatura de um dispositivo (unsubscribe do browser). */
export async function deleteSubscription(userId: string, endpoint: string) {
  await db
    .delete(pushSubscriptions)
    .where(
      and(
        eq(pushSubscriptions.user_id, userId),
        eq(pushSubscriptions.endpoint, endpoint)
      )
    )
}