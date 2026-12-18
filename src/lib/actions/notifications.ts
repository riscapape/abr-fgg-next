'use server'

import { eq } from 'drizzle-orm'
import { db } from '@/db/client'
import { pushSubscriptions } from '@/db/schema'
import { requireUser } from '@/lib/auth'
import { deleteSubscription, isPushConfigured, sendPushToUser } from '@/lib/services/push'

/**
 * Actions de push notifications (PWA). O cliente chama após
 * `pushManager.subscribe()` / `unsubscribe()` no browser.
 */

export type PushSubscriptionInput = {
  endpoint: string
  keys: { p256dh: string; auth: string }
}

export async function subscribePush(
  subscription: PushSubscriptionInput,
  userAgent?: string
) {
  const user = await requireUser()

  if (!isPushConfigured()) {
    throw new Error(
      'Notificações push não configuradas no servidor (defina NEXT_PUBLIC_VAPID_PUBLIC_KEY e VAPID_PRIVATE_KEY).'
    )
  }
  if (!subscription?.endpoint || !subscription?.keys?.p256dh || !subscription?.keys?.auth) {
    throw new Error('Assinatura de push inválida.')
  }
  // Endpoints de push service são sempre HTTPS.
  if (!/^https:\/\//.test(subscription.endpoint)) {
    throw new Error('Endpoint de push inválido.')
  }

  const now = new Date().toISOString()
  await db
    .insert(pushSubscriptions)
    .values({
      user_id: user.id,
      endpoint: subscription.endpoint,
      p256dh: subscription.keys.p256dh,
      auth: subscription.keys.auth,
      user_agent: userAgent?.slice(0, 300) ?? null,
      created_at: now,
      updated_at: now
    })
    .onConflictDoUpdate({
      target: pushSubscriptions.endpoint,
      set: {
        user_id: user.id,
        p256dh: subscription.keys.p256dh,
        auth: subscription.keys.auth,
        user_agent: userAgent?.slice(0, 300) ?? null,
        updated_at: now
      }
    })

  return { ok: true }
}

export async function unsubscribePush(endpoint: string) {
  const user = await requireUser()
  if (!endpoint) throw new Error('Endpoint inválido.')

  await deleteSubscription(user.id, endpoint)
  return { ok: true }
}

export async function sendTestPush() {
  const user = await requireUser()

  if (!isPushConfigured()) {
    throw new Error('Notificações push não configuradas no servidor.')
  }

  const result = await sendPushToUser(user.id, {
    title: 'Teste — ABR-FGG',
    body: 'Notificações funcionando! Você receberá avisos de qualificação às 8h e às 12h nos dias de corrida.',
    url: '/account/profile'
  })

  if (result.sent === 0) {
    throw new Error(
      'Não foi possível enviar o teste. Verifique se as notificações estão ativadas neste dispositivo.'
    )
  }

  return { ok: true, ...result }
}

/** Quantidade de dispositivos assinados pelo usuário (para a UI). */
export async function countPushSubscriptions(): Promise<number> {
  const user = await requireUser()
  const rows = await db
    .select({ id: pushSubscriptions.id })
    .from(pushSubscriptions)
    .where(eq(pushSubscriptions.user_id, user.id))
  return rows.length
}