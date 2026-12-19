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
| `TDProfile` | `technical_directors` | /qualys (ZS por peça), /driver, /dashboard |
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
- `office`/carro/piloto/DT/treino/testes/setup são sempre re-buscados (ficam frescos). O `TDProfile` só é chamado quando há DT sob contrato (o `office` indica), economizando cota; sem DT, o registro local é removido.
- O sync para automaticamente quando restam **20 chamadas** (reserva).
- **Visualizar páginas não consome cota** — tudo lê do banco/cache.

### Observações

- `Practice`/`Testing` são opcionais e viram aviso em caso de falha. Em fim de temporada, os endpoints da corrida são pulados.
- A extensão `abr-fgg-collector` e as rotas `/api/collector/*` continuam como **fallback** durante a transição. Ajuste `APP_URL` em `abr-fgg-collector/background.js` e o `host_permissions` em `manifest.json` se ainda for usá-la.

### Diretor técnico (DT) e ZS por peça

O endpoint `TDProfile` traz os atributos do DT sob contrato (P&D de mecânica/eletrônica/aerodinâmica, experiência…), gravados em `technical_directors`. Eles alimentam o **ZS (Zona de Satisfação) por peça** usado no refino de treinos (`/qualys`):

- `sz[peça] = ZS do piloto + ZS do DT (peça)`; o ZS do DT sai de `src/lib/gpro/formulas/dt.ts` (port fiel do `TechDirector` da ferramenta antiga).
- O `PartSetup` do planner usa a zona efetiva por peça (ramo `proCalc` do `PracticeHelper`), ajustando as faixas de satisfação conforme o DT.
- **Sem DT**, o comportamento é idêntico ao anterior (ZS só do piloto).
- O DT também aparece no `/dashboard` e no `/driver`. O setup ideal (`formulas/setup.ts`) ainda **não** considera o DT.

## PWA: instalável, offline e avisos de qualificação

A app é um **PWA instalável** (manifest + service worker em `public/sw.js`) com três camadas:

### Offline

- **Service worker** (`public/sw.js`): páginas visitadas ficam em cache (network-first com fallback); assets do build em cache-first; imagens stale-while-revalidate. Rotas `/api/*` e de autenticação nunca são cacheadas.
- **`experimental.useOffline`** (Next 16): navegações e Server Actions que falharem sem rede ficam **pendentes e reexecutam sozinhas** quando a conexão volta; o hook `useOffline` alimenta o banner global ("Sem conexão...").
- Escopo honesto: offline mostra a **última versão visitada** (dados defasados até o próximo sync). O logout apaga os caches do SW (navegadores compartilhados).

### Push: avisos de qualificação (8h e 12h)

- **Regra:** nos dias de corrida (calendário GPRO, `season_races.race_date`, fuso `NOTIFY_TIMEZONE` padrão `America/Sao_Paulo`, janela `NOTIFY_WINDOW_DAYS`), quem **ainda não fez a qualificação** recebe push às 8h e às 12h.
- **Checagem híbrida** (economiza cota): grid local (`qualy_results`) → cache `office` recente (sinal positivo) → chamada fresca ao `office` (1/usuário, teto `CRON_MAX_OFFICE_CALLS`). Sem conseguir verificar, **não** notifica (log `skipped_unverified` em `notification_logs`).
- **Agendamento:** Vercel Cron (`vercel.json`) chama `/api/cron/qualify-reminder/08` e `/12` (8h/12h Brasília = 11h/15h UTC). O endpoint exige `Authorization: Bearer $CRON_SECRET`.
- **Ativação:** em **Minha conta** → card "Avisos de qualificação". No iOS o app precisa estar instalado na Tela de Início (iOS 16.4+).
- Configuração: `NEXT_PUBLIC_VAPID_PUBLIC_KEY` + `VAPID_PRIVATE_KEY` (gere com `npx web-push generate-vapid-keys`), `CRON_SECRET`. Detalhes no `.env.example`.

### Temas

Tema **claro/escuro/sistema** com seletor no header (ícone de sol/lua/monitor), via `next-themes` (classe `dark` no `<html>`; variáveis CSS em `globals.css`).

## Scripts úteis

- `npm run db:migrate` — aplica as migrações Drizzle no Turso.
- `npm run db:import-dump` — importa o dump do Supabase para um banco vazio.
- `npm run db:set-password` — redefine uma senha e invalida sessões.
- `npm run seed` — popula pneus, pistas e a temporada 112.
- `npm run lint` / `npm run build`.
