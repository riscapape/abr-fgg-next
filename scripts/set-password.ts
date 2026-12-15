import dotenv from 'dotenv'

dotenv.config({ path: '.env.local', quiet: true })

async function main() {
  const [{ client, db }, { profiles, sessions }, { hashPassword, normalizeEmail }, { eq }] =
    await Promise.all([
      import('../src/db/client'),
      import('../src/db/schema'),
      import('../src/lib/password'),
      import('drizzle-orm')
    ])

  try {
    const [emailArg, password] = process.argv.slice(2)
    if (!emailArg || !password) {
      console.error('Uso: npx tsx scripts/set-password.ts <email> <nova-senha>')
      process.exitCode = 1
      return
    }
    if (password.length < 8) {
      console.error('A senha deve ter pelo menos 8 caracteres.')
      process.exitCode = 1
      return
    }

    const email = normalizeEmail(emailArg)
    const rows = await db.select().from(profiles).where(eq(profiles.email, email)).limit(1)
    const user = rows[0]
    if (!user) {
      console.error('Usuário não encontrado.')
      process.exitCode = 1
      return
    }

    await db.transaction(async tx => {
      await tx
        .update(profiles)
        .set({ password_hash: hashPassword(password), is_active: true })
        .where(eq(profiles.id, user.id))
      await tx.delete(sessions).where(eq(sessions.user_id, user.id))
    })

    console.log(`Senha atualizada para ${email}. Sessões antigas invalidadas.`)
  } finally {
    client.close()
  }
}

main().catch(error => {
  console.error(error)
  process.exitCode = 1
})
