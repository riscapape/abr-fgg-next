import { redirect } from 'next/navigation'
import { getCurrentUser } from '@/lib/auth'
import { GproConnectionCard } from '@/components/account/gpro-connection-card'
import { getGproConnection } from '@/lib/services/gpro-connection'

export default async function AccountGproPage() {
  const user = await getCurrentUser()
  if (!user) redirect('/login')

  const connection = await getGproConnection(user.id)

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Conexão GPRO</h1>
        <p className="text-sm text-muted-foreground">
          Conecte o seu token pessoal da API do GPRO para sincronizar piloto, carro, clima e
          testes. Cada usuário usa o próprio token, guardado criptografado no banco.
        </p>
      </div>

      <GproConnectionCard connection={connection} />
    </div>
  )
}