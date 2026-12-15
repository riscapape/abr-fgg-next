import { NextResponse } from 'next/server'
import { getApiTokenUser } from '@/lib/auth'
import { saveCollectorData } from '@/lib/services/user-data'

export const runtime = 'nodejs'

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      'Access-Control-Allow-Methods': 'POST, OPTIONS'
    }
  })
}

export async function POST(request: Request) {
  const user = await getApiTokenUser(request)
  if (!user) {
    return NextResponse.json({ error: 'Token inválido ou expirado.' }, { status: 401 })
  }

  const body = await request.json().catch(() => null)
  const data = body?.data ?? body
  if (!data || typeof data !== 'object') {
    return NextResponse.json({ error: 'Payload inválido.' }, { status: 400 })
  }

  const result = await saveCollectorData(user.id, data)
  return NextResponse.json(result)
}
