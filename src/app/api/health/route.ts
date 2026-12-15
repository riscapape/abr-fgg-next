import { NextResponse } from 'next/server'
import { count } from 'drizzle-orm'
import { db } from '@/db/client'
import { tracks } from '@/db/schema'

export async function GET() {
  try {
    const [row] = await db.select({ total: count() }).from(tracks)
    return NextResponse.json({ ok: true, tracks: row?.total ?? 0 })
  } catch {
    return NextResponse.json({ ok: false }, { status: 503 })
  }
}
