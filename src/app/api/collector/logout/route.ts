import { NextResponse } from 'next/server'
import { revokeApiToken } from '@/lib/auth'

export const runtime = 'nodejs'

export async function POST(request: Request) {
  const header = request.headers.get('authorization') ?? ''
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : ''
  if (token) await revokeApiToken(token)
  return NextResponse.json({ ok: true })
}
