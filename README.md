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
- `GPRO_TOKEN_ENC_KEY` — chave de 32 bytes em base64 para criptografar o token da API do GPRO (`openssl rand -base64 32`). Obrigatória para conectar contas do GPRO.
- Opcional: `GPRO_API_LANG` (padrão `br`) e `GPRO_API_BASE_URL` (padrão `https://gpro.net`).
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

## Autenticação

- Login por email/senha com sessões em cookie `httpOnly`.
- Usuários são criados/gerenciados por owners em `/admin/users`.
- Sem provedor de email configurado, links de redefinição são exibidos apenas no console em desenvolvimento e podem ser copiados pelo owner na administração.
- Health check: `GET /api/health`.

## Integração com a API oficial do GPRO

A coleta principal usa a **API pública oficial** (`https://gpro.net/{lang}/backend/api/v2`) em vez de scraping:

1. O usuário gera um token em `https://app.gpro.net/apiaccess` (somente leitura).
2. No menu do usuário, abra **Conexão GPRO** (`/account/gpro`), cole o token e clique em **Conectar e sincronizar**.
3. O token é criptografado (AES-256-GCM) e guardado em `gpro_connections`; o sync roda no servidor.
4. Cada sincronização consulta `office`, `UpdateCar`, `DriProfile`, `Practice` e `Testing`, grava em `cars`, `drivers` e `race_data` e guarda os payloads brutos em `gpro_api_cache`.
5. O botão **Sincronizar agora** pode ser usado a qualquer momento; a cota restante da API é exibida no card.
6. O calendário e as pistas são importados automaticamente: `Tracks` (cache de 7 dias) preenche `tracks.gpro_id` e `Calendar` (cache de 24h) atualiza a temporada ativa e as corridas em `season_races`.
7. As páginas **Carro** e **Piloto** mostram níveis/desgaste/PHA e atributos/contrato a partir dos dados sincronizados.
8. Os mercados de pilotos e diretores técnicos são baixados pelo servidor via `GetMarketFile` (arquivo público atualizado de hora em hora, **sem consumir cota**), guardados em `gpro_market_cache` e filtrados no servidor sob demanda.

Reserva de cota: o sync para automaticamente quando restam 20 chamadas. `Practice`/`Testing` são opcionais e viram aviso em caso de falha. Em fim de temporada, os endpoints da corrida são pulados. Cada usuário conecta o **próprio** token em **Conexão GPRO** (menu do usuário), salvo criptografado em `gpro_connections`; não existe token único de servidor.

Reserva de cota: o sync para automaticamente quando restam 20 chamadas. `Practice`/`Testing` são opcionais e viram aviso em caso de falha. Em fim de temporada, os endpoints da corrida são pulados.

A extensão `abr-fgg-collector` e as rotas `/api/collector/*` continuam disponíveis como **fallback** durante a transição. Ajuste `APP_URL` em `abr-fgg-collector/background.js` e o `host_permissions` em `manifest.json` se ainda for usá-la.

## Scripts úteis

- `npm run db:migrate` — aplica as migrações Drizzle no Turso.
- `npm run db:import-dump` — importa o dump do Supabase para um banco vazio.
- `npm run db:set-password` — redefine uma senha e invalida sessões.
- `npm run seed` — popula pneus, pistas e a temporada 112.
- `npm run lint` / `npm run build`.
