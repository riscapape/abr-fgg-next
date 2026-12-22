'use client'

import { useState, useTransition } from 'react'
import { HandshakeIcon, InfoIcon, ExternalLinkIcon } from 'lucide-react'
import { getSponsorProfile } from '@/lib/actions/gpro'
import { cn, decodeHtmlEntities } from '@/lib/utils'
import type { GproSponsorProfileResponse } from '@/lib/gpro/api'

function fmt(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—'
  const n = Number(value)
  if (Number.isFinite(n)) return n.toLocaleString('pt-BR')
  return String(value)
}

function scaleLabel(value: unknown): { text: string; level: number | null } {
  const n = Number(value)
  if (!Number.isFinite(n)) return { text: '—', level: null }
  return { text: `${n + 1}`, level: Math.max(0, Math.min(6, n)) }
}

function ScaleDots({ level }: { level: number | null }) {
  if (level === null) return <span className="text-xs text-muted-foreground">—</span>
  return (
    <span className="inline-flex items-center gap-0.5">
      {[0, 1, 2, 3, 4, 5, 6].map(i => (
        <span
          key={i}
          className={cn(
            'size-2 rounded-full',
            i <= level ? 'bg-violet-500' : 'bg-muted'
          )}
        />
      ))}
    </span>
  )
}

export function SponsorProfile({
  sponsorId,
  name
}: {
  sponsorId: number
  name: string | null
}) {
  const [profile, setProfile] = useState<GproSponsorProfileResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, startTransition] = useTransition()

  const load = () => {
    setError(null)
    startTransition(async () => {
      const result = await getSponsorProfile(sponsorId)
      if (result.ok && result.profile) {
        setProfile(result.profile)
      } else {
        setProfile(null)
        setError(result.error ?? 'Não foi possível carregar o perfil.')
      }
    })
  }

  if (profile) {
    const finances = scaleLabel(profile.finances)
    const expectations = scaleLabel(profile.expectations)
    const patience = scaleLabel(profile.patience)
    const reputation = scaleLabel(profile.reputation)
    const image = scaleLabel(profile.image)
    const negotiation = scaleLabel(profile.negotiation)

    return (
      <div className="mt-2 rounded-md border border-violet-500/20 bg-violet-500/5 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="flex items-center gap-2 text-sm font-semibold">
            <HandshakeIcon className="size-4 text-violet-500" />
            {decodeHtmlEntities(profile.name ?? name ?? 'Patrocinador')}
          </p>
          {profile.inNegotiation === 1 && (
            <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-600 dark:text-amber-400">
              em negociação
            </span>
          )}
          {profile.contractActive === 1 && (
            <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-600 dark:text-emerald-400">
              contrato ativo
            </span>
          )}
        </div>

        {profile.category && (
          <p className="mt-0.5 text-xs text-muted-foreground">
            {profile.category}
            {profile.country ? ` • ${profile.country}` : ''}
          </p>
        )}

        {profile.webSite && profile.webSite !== 'None' && (
          <a
            href={profile.webSite}
            target="_blank"
            rel="noreferrer"
            className="mt-1 inline-flex items-center gap-1 text-xs text-sky-600 hover:underline dark:text-sky-400"
          >
            <ExternalLinkIcon className="size-3" /> {profile.webSite}
          </a>
        )}

        <div className="mt-3 grid grid-cols-2 gap-2 text-xs sm:grid-cols-3">
          <div>
            <p className="text-muted-foreground">Finanças</p>
            <p className="flex items-center gap-2 font-medium">{finances.text} <ScaleDots level={finances.level} /></p>
          </div>
          <div>
            <p className="text-muted-foreground">Expectativas</p>
            <p className="flex items-center gap-2 font-medium">{expectations.text} <ScaleDots level={expectations.level} /></p>
          </div>
          <div>
            <p className="text-muted-foreground">Paciência</p>
            <p className="flex items-center gap-2 font-medium">{patience.text} <ScaleDots level={patience.level} /></p>
          </div>
          <div>
            <p className="text-muted-foreground">Reputação</p>
            <p className="flex items-center gap-2 font-medium">{reputation.text} <ScaleDots level={reputation.level} /></p>
          </div>
          <div>
            <p className="text-muted-foreground">Imagem</p>
            <p className="flex items-center gap-2 font-medium">{image.text} <ScaleDots level={image.level} /></p>
          </div>
          <div>
            <p className="text-muted-foreground">Negociação</p>
            <p className="flex items-center gap-2 font-medium">{negotiation.text} <ScaleDots level={negotiation.level} /></p>
          </div>
        </div>

        {(profile.carSpot || profile.amount || profile.duration) && (
          <div className="mt-2 grid grid-cols-3 gap-2 border-t pt-2 text-xs">
            {profile.carSpot && (
              <div>
                <p className="text-muted-foreground">Espaço</p>
                <p className="font-medium">{profile.carSpot}</p>
              </div>
            )}
            {profile.amount != null && (
              <div>
                <p className="text-muted-foreground">Valor</p>
                <p className="font-medium">${fmt(profile.amount)}</p>
              </div>
            )}
            {profile.duration != null && (
              <div>
                <p className="text-muted-foreground">Duração</p>
                <p className="font-medium">{fmt(profile.duration)} corrida(s)</p>
              </div>
            )}
          </div>
        )}

        {profile.negLog && profile.negLog.length > 0 && (
          <div className="mt-3 border-t pt-2">
            <p className="text-xs font-medium text-muted-foreground">Log de negociação</p>
            <ul className="mt-1 space-y-1 text-xs">
              {profile.negLog.slice(0, 5).map((entry, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className="shrink-0 text-muted-foreground">{entry.date ?? ''}</span>
                  <span>{decodeHtmlEntities(entry.text ?? '')}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="mt-2 flex items-center gap-2">
      <button
        type="button"
        onClick={load}
        disabled={loading}
        className={cn(
          'inline-flex items-center gap-1.5 rounded-md border border-violet-500/30 bg-violet-500/10 px-2.5 py-1 text-xs font-medium text-violet-700 transition-colors hover:bg-violet-500/20 disabled:opacity-60 dark:text-violet-300'
        )}
      >
        <InfoIcon className="size-3.5" />
        {loading ? 'Carregando perfil…' : 'Ver perfil'}
      </button>
      {error && (
        <span className="text-xs text-rose-600 dark:text-rose-400">{error}</span>
      )}
    </div>
  )
}
