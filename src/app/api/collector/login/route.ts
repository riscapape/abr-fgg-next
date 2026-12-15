import { NextResponse } from 'next/server'
import { authenticate, createApiToken } from '@/lib/auth'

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
  const body = await request.json().catch(() => null)
  const email = typeof body?.email === 'string' ? body.email : ''
  const password = typeof body?.password === 'string' ? body.password : ''

  if (!email || !password) {
    return NextResponse.json({ error: 'Informe email e senha.' }, { status: 400 })
  }

  const result = await authenticate(email, password)
  if ('error' in result) {
    return NextResponse.json({ error: result.error }, { status: 401 })
  }

  const token = await createApiToken(result.user.id, 'Extensão Chrome')
  return NextResponse.json({
    token,
    user: { id: result.user.id, email: result.user.email }
  })
}
