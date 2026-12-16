import { redirect } from 'next/navigation'
import { getCurrentUser } from '@/lib/auth'
import { AppHeader } from '@/components/layout/app-header'
import {
  getGproConnection,
  getGproConnectionState
} from '@/lib/services/gpro-connection'
import type { SessionProfile } from '@/types'

export default async function AppLayout({
  children
}: {
  children: React.ReactNode
}) {
  const user = await getCurrentUser()
  if (!user) redirect('/login')

  const sessionProfile: SessionProfile = {
    id: user.id,
    email: user.email,
    fullName: user.full_name,
    role: user.role
  }

  const gproConnection = await getGproConnection(user.id)
  const gproState = getGproConnectionState(gproConnection)

  return (
    <div className="min-h-screen bg-muted/30">
      <AppHeader profile={sessionProfile} gproState={gproState} />
      <main className="mx-auto w-full max-w-6xl p-4 md:p-6">{children}</main>
    </div>
  )
}
