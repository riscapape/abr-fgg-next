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

A coleta usa a **API pública oficial** (`https://gpro.net/{lang}/backend/api/v2`) em vez de scraping.

### Conexão

1. O usuário gera um token em `https://app.gpro.net/apiaccess` (somente leitura).
2. No menu do usuário, abra **Conexão GPRO** (`/account/gpro`), cole o token e clique em **Conectar e sincronizar**.
3. O token é criptografado (AES-256-GCM) e guardado em `gpro_connections`. Cada usuário conecta o **próprio** token — não existe token único de servidor.

### Endpoints sincronizados

| Endpoint | Guardado em | Usado em |
|---|---|---|
| `office` | `gpro_api_cache` | contexto (temporada/corrida/pista) |
| `UpdateCar` | `cars`, `race_data` (PHA) | /car |
| `DriProfile` | `drivers` | /driver |
| `Practice` | `race_data` (clima) | /qualys |
| `Testing` | `race_data` (teste) | /testes |
| `RaceSetup` | `race_setups` | /corrida (setup real) |
| `RaceReplay` | `race_replays` | /corrida (última corrida) |
| `Standings` | `standings_snapshots` | /grupo |
| `NegOverview` | `gpro_api_cache` | /sponsors |
| `AvailSponsors` | `gpro_api_cache` | /sponsors |
| `Tracks` | `tracks.gpro_id` | vínculo de pistas |
| `Calendar` | `seasons`, `season_races` | temporada/calendário |
| `GetMarketFile` | `gpro_market_cache` | /mercado, /mercado-dt |

### Economia de cota

- **TTL:** `Tracks` (7d), `Calendar` (24h), `RaceReplay`/`Standings` (6h) e `NegOverview`/`AvailSponsors` (12h) pulam a busca quando já foram coletados há pouco (constantes no topo de `src/lib/gpro/sync.ts`).
- `office`/carro/piloto/treino/testes/setup são sempre re-buscados (ficam frescos).
- O sync para automaticamente quando restam **20 chamadas** (reserva).
- **Visualizar páginas não consome cota** — tudo lê do banco/cache.

### Observações

- `Practice`/`Testing` são opcionais e viram aviso em caso de falha. Em fim de temporada, os endpoints da corrida são pulados.
- A extensão `abr-fgg-collector` e as rotas `/api/collector/*` continuam como **fallback** durante a transição. Ajuste `APP_URL` em `abr-fgg-collector/background.js` e o `host_permissions` em `manifest.json` se ainda for usá-la.

## Scripts úteis

- `npm run db:migrate` — aplica as migrações Drizzle no Turso.
- `npm run db:import-dump` — importa o dump do Supabase para um banco vazio.
- `npm run db:set-password` — redefine uma senha e invalida sessões.
- `npm run seed` — popula pneus, pistas e a temporada 112.
- `npm run lint` / `npm run build`.
