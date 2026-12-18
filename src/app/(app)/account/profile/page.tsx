import Link from 'next/link'
import { redirect } from 'next/navigation'
import { eq } from 'drizzle-orm'
import { getCurrentUser } from '@/lib/auth'
import { db } from '@/db/client'
import { pushSubscriptions } from '@/db/schema'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '@/components/ui/card'
import { ProfileForm } from '@/components/account/profile-form'
import { EmailForm } from '@/components/account/email-form'
import { PasswordForm } from '@/components/account/password-form'
import { PushNotificationsCard } from '@/components/account/push-notifications-card'
import { buttonVariants } from '@/components/ui/button'
import { getGproConnection } from '@/lib/services/gpro-connection'
import { isPushConfigured } from '@/lib/services/push'

export default async function AccountProfilePage() {
  const user = await getCurrentUser()
  if (!user) redirect('/login')

  const [connection, subscriptionRows] = await Promise.all([
    getGproConnection(user.id),
    db
      .select({ id: pushSubscriptions.id })
      .from(pushSubscriptions)
      .where(eq(pushSubscriptions.user_id, user.id))
  ])

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Minha conta</h1>
        <p className="text-sm text-muted-foreground">
          Altere seu nome, email e senha.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Conexão GPRO</CardTitle>
          <CardDescription>
            Gerencie sua conexão com a API oficial do GPRO.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-muted-foreground">
            {!connection
              ? 'Você ainda não conectou seu token do GPRO.'
              : connection.status === 'ok'
                ? `Conectado como ${
                    connection.name ||
                    (connection.managerId ? `#${connection.managerId}` : '—')
                  }.`
                : 'Há um problema com sua conexão. Reconecte seu token.'}
          </p>
          <Link
            href="/account/gpro"
            className={buttonVariants({ variant: 'outline', size: 'sm' })}
          >
            {connection ? 'Gerenciar conexão' : 'Conectar token'}
          </Link>
        </CardContent>
      </Card>

      <PushNotificationsCard
        configured={isPushConfigured()}
        initiallySubscribed={subscriptionRows.length > 0}
      />

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Perfil</CardTitle>
            <CardDescription>Atualize seu nome.</CardDescription>
          </CardHeader>
          <CardContent>
            <ProfileForm initialName={user.full_name ?? ''} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Email</CardTitle>
            <CardDescription>Atualize seu email de acesso.</CardDescription>
          </CardHeader>
          <CardContent>
            <EmailForm currentEmail={user.email} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Senha</CardTitle>
            <CardDescription>Atualize sua senha.</CardDescription>
          </CardHeader>
          <CardContent>
            <PasswordForm />
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
