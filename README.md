# ABR-FGG

Aplicação Next.js para planejamento e análise de corridas, usando **Turso (SQLite/libSQL)** como banco de dados.

## Configuração

1. Instale as dependências:

```bash
npm install
```

2. Crie `.env.local` a partir de `.env.example` e preencha:

- `TURSO_DATABASE_URL`
- `TURSO_AUTH_TOKEN`
- `NEXT_PUBLIC_APP_URL`
- Opcional: para envio de recuperação de senha, configure SMTP (`SMTP_USER`, `SMTP_PASS`, opcionalmente `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE` e `EMAIL_FROM`) ou Resend (`RESEND_API_KEY` e `EMAIL_FROM`). SMTP tem precedência quando configurado.

3. Aplique as migrações do banco:

```bash
npm run db:migrate
```

4. Opcional: importe um dump lógico do Supabase ou rode o seed:

```bash
npm run db:import-dump
npm run seed
```

5. Defina a senha inicial de um usuário existente (necessário após importar do Supabase):

```bash
npm run db:set-password -- usuario@email.com "sua-senha-forte"
```

6. Inicie o servidor:

```bash
npm run dev
```

## Autenticação e coletor

- Login por email/senha com sessões em cookie `httpOnly`.
- Usuários são criados/gerenciados por owners em `/admin/users`.
- Sem provedor de email configurado, links de redefinição são exibidos apenas no console em desenvolvimento e podem ser copiados pelo owner na administração.
- A extensão `abr-fgg-collector` usa a API `/api/collector/*` com token pessoal revogável. Ajuste `APP_URL` em `abr-fgg-collector/background.js` e o `host_permissions` em `manifest.json` para a URL pública em produção.
- Health check: `GET /api/health`.

## Scripts úteis

- `npm run db:migrate` — aplica as migrações Drizzle no Turso.
- `npm run db:import-dump` — importa o dump do Supabase para um banco vazio.
- `npm run db:set-password` — redefine uma senha e invalida sessões.
- `npm run seed` — popula pneus, pistas e a temporada 112.
- `npm run lint` / `npm run build`.
