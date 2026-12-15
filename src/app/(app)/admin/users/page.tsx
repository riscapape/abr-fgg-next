import { redirect } from 'next/navigation'
import { getCurrentUser } from '@/lib/auth'
import { UserList } from '@/components/admin/user-list'
import { CreateUserForm } from '@/components/admin/create-user-form'
import { listUsers } from '@/lib/actions/admin'

export default async function AdminUsersPage() {
  const user = await getCurrentUser()
  if (!user) redirect('/login')
  if (user.role !== 'owner') redirect('/dashboard')

  const users = await listUsers()

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Administração de Usuários</h1>
        <p className="text-sm text-muted-foreground">
          Gerencie os managers cadastrados no sistema.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-1">
          <CreateUserForm />
        </div>

        <div className="lg:col-span-2">
          <UserList users={users} />
        </div>
      </div>
    </div>
  )
}
