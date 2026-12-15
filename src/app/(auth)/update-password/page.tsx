import Link from 'next/link'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '@/components/ui/card'
import { UpdatePasswordForm } from '@/components/auth/update-password-form'
import { getValidResetToken } from '@/lib/auth'

export default async function UpdatePasswordPage({
  searchParams
}: {
  searchParams: Promise<{ token?: string }>
}) {
  const params = await searchParams
  const token = params.token ?? ''
  const reset = token ? await getValidResetToken(token) : null

  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <CardTitle className="text-2xl">Definir nova senha</CardTitle>
        <CardDescription>
          Escolha uma nova senha para sua conta.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        {reset ? (
          <UpdatePasswordForm token={token} />
        ) : (
          <>
            <p className="text-sm text-muted-foreground">
              Este link de redefinição é inválido ou expirou. Solicite um novo link.
            </p>
            <Link
              href="/forgot-password"
              className="text-sm text-primary underline-offset-4 hover:underline"
            >
              Solicitar novo link
            </Link>
          </>
        )}
      </CardContent>
    </Card>
  )
}
