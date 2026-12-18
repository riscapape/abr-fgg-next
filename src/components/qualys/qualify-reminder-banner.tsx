import { AlertTriangleIcon } from 'lucide-react'
import { getPendingQualifyNotice } from '@/lib/services/qualify-reminders'

/**
 * Banner in-app de qualificação pendente (complementa o push).
 * A lógica de verificação vive em `getPendingQualifyNotice` (camada de
 * serviço) — o componente só renderiza o resultado.
 */
export async function QualifyReminderBanner({ userId }: { userId: string }) {
  const notice = await getPendingQualifyNotice(userId)
  if (!notice) return null

  return (
    <div
      role="status"
      className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-800 dark:text-amber-300"
    >
      <AlertTriangleIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div>
        <p className="font-medium">
          Qualificação da corrida {notice.raceNumber} pendente
        </p>
        <p className="mt-0.5 text-xs opacity-90">
          Segundo sua última sincronização, você ainda não fez a qualificação
          de hoje. Ative os avisos push em{' '}
          <a href="/account/profile" className="font-medium underline">
            Minha conta
          </a>{' '}
          para receber lembretes às 8h e às 12h.
        </p>
      </div>
    </div>
  )
}