'use client'

import { useEffect } from 'react'
import { toast } from 'sonner'

/**
 * Registra o service worker (/sw.js) e oferece a atualização controlada:
 * quando um novo SW é instalado, mostra um toast; ao clicar em "Recarregar",
 * pede SKIP_WAITING e recarrega a página.
 */
export function PwaRegister() {
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return

    let toastShown = false

    navigator.serviceWorker
      .register('/sw.js', { scope: '/', updateViaCache: 'none' })
      .then(registration => {
        registration.addEventListener('updatefound', () => {
          const installing = registration.installing
          if (!installing) return

          installing.addEventListener('statechange', () => {
            // `installed` + controller presente = é uma ATUALIZAÇÃO
            // (no primeiro registro não há controller, então não avisa).
            if (
              installing.state === 'installed' &&
              navigator.serviceWorker.controller &&
              !toastShown
            ) {
              toastShown = true
              toast.info('Nova versão do app disponível.', {
                action: {
                  label: 'Recarregar',
                  onClick: () => {
                    installing.postMessage({ type: 'SKIP_WAITING' })
                    window.location.reload()
                  }
                }
              })
            }
          })
        })
      })
      .catch(() => {
        // Falha ao registrar o SW não pode quebrar o app (offline/push ficam
        // apenas indisponíveis).
      })
  }, [])

  return null
}