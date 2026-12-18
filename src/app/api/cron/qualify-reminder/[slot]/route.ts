import type { NextRequest } from 'next/server'
import {
  runQualifyReminder,
  type QualifySlot
} from '@/lib/services/qualify-reminders'

/**
 * Cron de lembrete de qualificação (8h e 12h, horário de Brasília).
 *
 * Chamado pela Vercel Cron (GET, com `Authorization: Bearer $CRON_SECRET`
 * quando CRON_SECRET está definido no projeto) ou manualmente:
 *   curl -X POST https://app/api/cron/qualify-reminder/08 \
 *     -H "Authorization: Bearer $CRON_SECRET"
 */

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function isAuthorized(request: NextRequest): boolean {
  const secret = process.env.CRON_SECRET
  if (!secret) return false
  return request.headers.get('authorization') === `Bearer ${secret}`
}

async function handle(
  request: NextRequest,
  params: Promise<{ slot: string }>
) {
  if (!isAuthorized(request)) {
    return Response.json({ ok: false, error: 'Não autorizado.' }, { status: 401 })
  }

  const { slot } = await params
  if (slot !== '08' && slot !== '12') {
    return Response.json(
      { ok: false, error: 'Slot inválido (use 08 ou 12).' },
      { status: 400 }
    )
  }

  try {
    const result = await runQualifyReminder(slot as QualifySlot)
    return Response.json(result)
  } catch (error) {
    console.error('[cron] qualify-reminder falhou:', error)
    return Response.json(
      {
        ok: false,
        error: error instanceof Error ? error.message : 'Erro desconhecido.'
      },
      { status: 500 }
    )
  }
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ slot: string }> }
) {
  return handle(request, context.params)
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ slot: string }> }
) {
  return handle(request, context.params)
}