'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { updateProfileEmail } from '@/lib/actions/auth'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { toast } from 'sonner'

export function EmailForm({ currentEmail }: { currentEmail: string }) {
  const router = useRouter()

  const [email, setEmail] = useState(currentEmail)
  const [loading, setLoading] = useState(false)

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()

    if (!email.trim()) {
      toast.error('Informe o email.')
      return
    }

    setLoading(true)

    try {
      await updateProfileEmail(email)
    } catch (error) {
      setLoading(false)
      toast.error(error instanceof Error ? error.message : 'Erro ao atualizar email.')
      return
    }

    setLoading(false)
    toast.success('Email atualizado com sucesso.')
    router.refresh()
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="email">Email</Label>
        <Input
          id="email"
          type="email"
          placeholder="seu@email.com"
          value={email}
          onChange={event => setEmail(event.target.value)}
          required
        />
      </div>

      <Button type="submit" disabled={loading}>
        {loading ? 'Salvando...' : 'Salvar email'}
      </Button>
    </form>
  )
}