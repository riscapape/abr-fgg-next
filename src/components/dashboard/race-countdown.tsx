import { FlagIcon, TimerIcon } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import type { GproOfficeResponse } from '@/lib/gpro/api'
import { computeCountdown, formatCountdown } from '@/lib/gpro/countdown'

/**
 * Contagem regressiva de qualy/corrida a partir do cache do office.
 * Render estática no servidor: o valor é corrigido pelo tempo decorrido desde
 * o último sync e atualizado a cada reload/sincronização (sem client tick).
 */
export function RaceCountdown({
  office,
  fetchedAt
}: {
  office: GproOfficeResponse | null
  fetchedAt: string | null
}) {
  const { raceSeconds, qualSeconds } = computeCountdown(office, fetchedAt)

  if (raceSeconds == null && qualSeconds == null) return null

  return (
    <div className="flex flex-wrap gap-2">
      {qualSeconds != null && qualSeconds > 0 && (
        <Badge variant="outline" className="gap-1">
          <TimerIcon className="h-3 w-3" />
          Qualy em {formatCountdown(qualSeconds)}
        </Badge>
      )}
      {raceSeconds != null && raceSeconds > 0 && (
        <Badge variant="outline" className="gap-1">
          <FlagIcon className="h-3 w-3" />
          Corrida em {formatCountdown(raceSeconds)}
        </Badge>
      )}
    </div>
  )
}