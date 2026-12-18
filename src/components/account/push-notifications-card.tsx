'use client'

import { useEffect, useState, useSyncExternalStore } from 'react'
import { toast } from 'sonner'
import { BellIcon, BellOffIcon, BellRingIcon, Loader2Icon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '@/components/ui/card'
import {
  sendTestPush,
  subscribePush,
  unsubscribePush
} from '@/lib/actions/notifications'

type PushState =
  | 'checking'
  | 'unsupported'
  | 'not-configured'
  | 'denied'
  | 'off'
  | 'on'

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4)
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/')
  const rawData = window.atob(base64)
  const outputArray = new Uint8Array(new ArrayBuffer(rawData.length))
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i)
  }
  return outputArray
}

// ===== Dica de instalação no iOS (push exige app instalado na tela
// inicial, iOS 16.4+). matchMedia é um external store → useSyncExternalStore.

const STANDALONE_QUERY = '(display-mode: standalone)'

function isIOSDevice(): boolean {
  if (typeof navigator === 'undefined') return false
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return /iPad|iPhone|iPod/.test(navigator.userAgent) && !(window as any).MSStream
}

function isIosNotInstalled(): boolean {
  return isIOSDevice() && !window.matchMedia(STANDALONE_QUERY).matches
}

function subscribeStandalone(onChange: () => void): () => void {
  const mql = window.matchMedia(STANDALONE_QUERY)
  mql.addEventListener('change', onChange)
  return () => mql.removeEventListener('change', onChange)
}

export function PushNotificationsCard({
  configured,
  initiallySubscribed
}: {
  configured: boolean
  initiallySubscribed: boolean
}) {
  const [state, setState] = useState<PushState>('checking')
  const [busy, setBusy] = useState(false)

  // Dica de instalação no iOS (push exige app instalado na tela inicial,
  // iOS 16.4+).
  const iosHint = useSyncExternalStore(subscribeStandalone, isIosNotInstalled, () => false)

  useEffect(() => {
    let cancelled = false

    async function check() {
      if (!configured) {
        if (!cancelled) setState('not-configured')
        return
      }
      if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
        if (!cancelled) setState('unsupported')
        return
      }
      try {
        if (Notification.permission === 'denied') {
          if (!cancelled) setState('denied')
          return
        }
        const registration = await navigator.serviceWorker.getRegistration()
        const subscription = registration
          ? await registration.pushManager.getSubscription()
          : null
        if (!cancelled) setState(subscription ? 'on' : 'off')
      } catch {
        if (!cancelled) setState('off')
      }
    }

    check()
    return () => {
      cancelled = true
    }
  }, [configured])

  // Usuário tinha assinatura no banco mas o browser perdeu (limpeza de
  // dados do site) — tenta re-assinar silenciosamente quando possível.
  useEffect(() => {
    if (state !== 'off' || !initiallySubscribed || busy) return
    let cancelled = false
    async function reSubscribe() {
      try {
        if (Notification.permission !== 'granted') return
        if (!('serviceWorker' in navigator) || !('PushManager' in window)) return
        const registration = await navigator.serviceWorker.ready
        const existing = await registration.pushManager.getSubscription()
        if (existing || cancelled) return
        const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY
        if (!publicKey) return
        const subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(publicKey)
        })
        const json = subscription.toJSON()
        if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) return
        await subscribePush(
          { endpoint: json.endpoint, keys: { p256dh: json.keys.p256dh, auth: json.keys.auth } },
          navigator.userAgent
        )
        if (!cancelled) setState('on')
      } catch {
        // Re-assinatura é melhor-esforço.
      }
    }
    reSubscribe()
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, initiallySubscribed])

  async function handleEnable() {
    setBusy(true)
    try {
      const permission = await Notification.requestPermission()
      if (permission !== 'granted') {
        setState('denied')
        toast.error('Permissão de notificações negada no browser.')
        return
      }

      const registration = await navigator.serviceWorker.ready
      const existing = await registration.pushManager.getSubscription()
      const subscription =
        existing ??
        (await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(
            process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!
          )
        }))

      const json = subscription.toJSON()
      if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) {
        throw new Error('Assinatura incompleta.')
      }

      await subscribePush(
        {
          endpoint: json.endpoint,
          keys: { p256dh: json.keys.p256dh, auth: json.keys.auth }
        },
        navigator.userAgent
      )

      setState('on')
      toast.success('Avisos de qualificação ativados!')
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Erro ao ativar os avisos.'
      )
    } finally {
      setBusy(false)
    }
  }

  async function handleDisable() {
    setBusy(true)
    try {
      const registration = await navigator.serviceWorker.getRegistration()
      const subscription = registration
        ? await registration.pushManager.getSubscription()
        : null
      if (subscription) {
        await subscription.unsubscribe()
        await unsubscribePush(subscription.endpoint)
      }
      setState('off')
      toast.success('Avisos desativados neste dispositivo.')
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Erro ao desativar os avisos.'
      )
    } finally {
      setBusy(false)
    }
  }

  async function handleTest() {
    setBusy(true)
    try {
      await sendTestPush()
      toast.success('Notificação de teste enviada!')
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Erro ao enviar o teste.'
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <BellIcon className="size-4" aria-hidden />
          Avisos de qualificação
        </CardTitle>
        <CardDescription>
          Receba um push às <strong>8h</strong> e às <strong>12h</strong> nos
          dias de corrida se você ainda não fez a qualificação.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {iosHint && state !== 'on' && (
          <p className="rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-400">
            No iPhone/iPad, instale o app na Tela de Início (Compartilhar →{' '}
            <strong>Adicionar à Tela de Início</strong>) antes de ativar —
            notificações exigem o app instalado (iOS 16.4+).
          </p>
        )}

        {state === 'checking' && (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2Icon className="size-4 animate-spin" aria-hidden />
            Verificando suporte...
          </p>
        )}

        {state === 'unsupported' && (
          <p className="text-sm text-muted-foreground">
            Seu navegador não suporta notificações push (web push). Use Chrome,
            Firefox, Safari 16+ ou Edge atualizados.
          </p>
        )}

        {state === 'not-configured' && (
          <p className="text-sm text-muted-foreground">
            Push não configurado no servidor. Defina{' '}
            <code className="text-xs">NEXT_PUBLIC_VAPID_PUBLIC_KEY</code> e{' '}
            <code className="text-xs">VAPID_PRIVATE_KEY</code> no ambiente.
          </p>
        )}

        {state === 'denied' && (
          <p className="text-sm text-muted-foreground">
            Notificações bloqueadas nas configurações do browser para este
            site. Libere permissão de notificações e volte aqui.
          </p>
        )}

        {state === 'off' && (
          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={handleEnable} disabled={busy || !configured}>
              {busy && <Loader2Icon className="size-4 animate-spin" aria-hidden />}
              Ativar avisos
            </Button>
            <span className="text-xs text-muted-foreground">
              {initiallySubscribed
                ? 'Havia uma assinatura salva neste navegador.'
                : 'Você precisará autorizar notificações no browser.'}
            </span>
          </div>
        )}

        {state === 'on' && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="flex items-center gap-2 text-sm font-medium text-green-600 dark:text-green-500">
              <BellRingIcon className="size-4" aria-hidden />
              Avisos ativados neste dispositivo
            </span>
            <div className="ml-auto flex gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={handleTest}
                disabled={busy}
              >
                {busy && <Loader2Icon className="size-4 animate-spin" aria-hidden />}
                Enviar teste
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={handleDisable}
                disabled={busy}
                className="text-red-600 hover:text-red-600"
              >
                <BellOffIcon className="size-4" aria-hidden />
                Desativar
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}