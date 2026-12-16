# Plano de Implementação — Expansão da Integração GPRO

> **Documento de planejamento técnico.** Analisa o dump da API pública oficial do GPRO
> (`dumps/gpro-public-api.yml`, OpenAPI 3.0.3, v2.0.0, 36 endpoints) contra o estado atual
> do projeto `abr-fgg` e define um roadmap concreto de implementações, mudanças e melhorias.
>
> **Data:** 2026-12-15
> **Escopo:** integração GPRO, modelo de dados, sync, mercado, análise de corrida e sistema geral.

---

## 1. Sumário executivo

O projeto hoje usa **6 dos 36 endpoints** da API oficial do GPRO
(`Menu`, `office`, `UpdateCar`, `DriProfile`, `Practice`, `Testing`). Toda a estratégia,
mercado, temporada e telemetria dependem de **dados manuais ou de scraping via extensão de
navegador** (`abr-fgg-collector` + `DriversMarket.json` de 4,9 MB + `data/*.json`).

A API oficial já expõe, de forma estruturada e autenticada por token, praticamente tudo isso —
e muito mais: setup real da corrida, replay volta a volta, resultados de classificatório,
calendário, recordes de pista, mercado oficial de staff, patrocinadores, histórico e economia.

**Oportunidade central:** migrar de "dados manuais + scraping" para "API oficial como fonte
primária", adicionar análise de corrida profunda e automatizar o que hoje é feito à mão.

**Ganho esperado:**
- Fim da dependência da extensão de navegador (que o próprio README já chama de "fallback").
- Planejamento de estratégia基于 dados reais (`RaceSetup`) em vez de entrada manual.
- Análise de corrida volta a volta (`RaceReplay`) para detectar onde se perde tempo.
- Temporada, pistas e mercado atualizados automaticamente.
- Base para módulos novos (sponsors, economia, histórico, rivalidade de grupo).

---

## 2. Estado atual (inventário)

### 2.1 Stack
- **Framework:** Next.js 16 (App Router, Server Actions), React 19.
- **Banco:** Turso (libSQL/SQLite) via `@libsql/client` + Drizzle ORM.
- **Validação:** Zod v4. **UI:** Base UI + Tailwind v4 + shadcn-style components.
- **Auth:** sessão em cookie `httpOnly`, senha hasheada, recuperação por email (SMTP/Resend).

### 2.2 Endpoints GPRO atualmente usados
| Endpoint | OperationId | Onde é usado |
|---|---|---|
| `Menu` | `Menu` | Validação do token em `connectGproToken` |
| `office` | `Office` | Contexto temporada/corrida/pista, status piloto/DT |
| `UpdateCar` | `GetCar` | Níveis + desgaste das peças, PHA |
| `DriProfile` | `GetDriverProfile` | Atributos do piloto |
| `Practice` | `GetPracticeQ1` | Voltas de treino + Q1 + clima |
| `Testing` | `GetTesting` | Stints de teste |

### 2.3 Modelo de dados atual (`src/db/schema.ts`)
`profiles`, `sessions`, `password_reset_tokens`, `api_tokens`, `tracks`, `tires`, `seasons`,
`season_races`, `cars`, `drivers`, `race_data`, `race_telemetry`, `season_plan_races`,
`gpro_connections`, `gpro_sync_logs`, `gpro_api_cache`.

### 2.4 Pontos fracos identificados
1. **Mercado:** usa `GetMarketFile` (legado, sem auth) → JSON estático → localStorage → extensão.
   Não é server-side, não é filtrável de verdade, não é confiável.
2. **Temporada/calendário:** `seed.ts` + `data/temporada.json` manuais.
3. **Pistas:** `data/pistas.json` estático, sem recordes nem atualização.
4. **Telemetria:** scraping da UI do GPRO via extensão (`content.js`/`background.js`), frágil.
5. **Estratégia:** planejamento manual em `planejamento`/`estrategias`; não importa o setup real.
6. **Sync:** apenas manual ("Sincronizar agora"); sem agendamento; cota mal orçada.
7. **Cache:** `gpro_api_cache` tem 1 linha por endpoint (sobrescreve) — não serve para histórico.
8. **Types:** respostas tipadas como `unknown`/`Record<string, unknown>`; sem validação Zod.
9. **Token por usuário (corretude multi-usuário):** existe um fallback `getEnvGproToken()` em
   `src/lib/services/gpro-connection.ts:43` que lê `GPRO_API_TOKEN` do ambiente. Se o usuário não
   tem conexão no banco, `getGproToken()` retorna esse **token único compartilhado** — todos os
   usuários sem token pessoal herdam o manager do dono do ambiente. O `GproConnectionCard` ainda
   expõe o prop `hasEnvToken` e um ramo "Conectado via ambiente" que incentiva esse uso. Além
   disso, a conexão hoje só é alcançada via "Minha conta" (`/account/profile`), sem entrada direta
   no menu do usuário.

---

## 3. Análise de gaps — endpoints disponíveis vs. usados

A API expõe **36 endpoints**. Usados: 6. Abaixo o gap agrupado por tag oficial.

### 3.1 Manager Resources
| Endpoint | Status | Valor |
|---|---|---|
| `Menu` | ✅ usado | — |
| `office` | ✅ usado | — |
| `UpdateCar` | ✅ usado | — |
| `CCPHistory` | ❌ (supporter) | Histórico de CCPs |
| `NegotiateSponsor` | ❌ | Perfil de patrocinador |
| `StaffAndFacilities` | ❌ | Staff + facilities atuais |
| `SFHistory` | ❌ (supporter) | Histórico staff/facilities |
| `RaceAnalysis` | ❌ (supporter) | Análise profunda de corrida |
| `EconomyHistory` | ❌ | Histórico econômico (table/graph) |

### 3.2 Race Preparation
| Endpoint | Status | Valor |
|---|---|---|
| `Practice` | ✅ usado | — |
| `Testing` | ✅ usado | — |
| `Qualify2` | ❌ | Volta do Q2 |
| `RaceSetup` | ❌ | **Setup real da corrida (alto valor)** |

### 3.3 Race Statistics
| Endpoint | Status | Valor |
|---|---|---|
| `QStandings` | ❌ | Classificação de qualy + grid |
| `QualifyStats` | ❌ | Estatísticas de qualy |
| `QualifyResults` | ❌ | Resultados Q1/Q2/SG |
| `TestingStandings` | ❌ | Classificação de testes |
| `RaceReplay` | ❌ | **Replay volta a volta (alto valor)** |
| `RaceSummary` | ❌ | Resumo da corrida |

### 3.4 Staff
| Endpoint | Status | Valor |
|---|---|---|
| `GetMarketFile` | ⚠️ legado (sem auth) | Substituível por abaixo |
| `AvailDrivers` | ❌ | **Mercado oficial de pilotos (filtros/paginação)** |
| `DriProfile` | ✅ usado | — |
| `AvailTDs` | ❌ | **Mercado oficial de DTs** |
| `TDProfile` | ❌ | Perfil do DT |
| `LastTransfers` | ❌ | Últimas transferências do grupo |
| `ViewStaff` | ❌ | Staff do grupo |

### 3.5 Group
| Endpoint | Status | Valor |
|---|---|---|
| `AvailSponsors` | ❌ | Patrocinadores disponíveis |
| `ManSponsors` | ❌ | Patrocinadores assinados dos managers |
| `Standings` | ❌ | Classificação da temporada |
| `MoneyLevels` | ❌ | Níveis de dinheiro/carro do grupo |

### 3.6 Season
| Endpoint | Status | Valor |
|---|---|---|
| `Calendar` | ❌ | **Calendário oficial (auto-gerar temporada)** |
| `TyreSuppliers` | ❌ | Fornecedores de pneus da temporada |

### 3.7 Tracks
| Endpoint | Status | Valor |
|---|---|---|
| `Tracks` | ❌ | Preview de todas as pistas |
| `TrackProfile` | ❌ | **Perfil + recordes + imagem (alto valor)** |

### 3.8 History
| Endpoint | Status | Valor |
|---|---|---|
| `History` | ❌ | 8 tabelas históricas (classificação, calendar, copas, times, nações…) |

**Resumo:** 6 usados, 30 disponíveis. Foco nas de **alto valor**: `RaceSetup`, `RaceReplay`,
`TrackProfile`, `Calendar`, `AvailDrivers`/`AvailTDs`, `QualifyResults`.

---

## 4. Arquitetura proposta

```
┌─────────────────────────────────────────────────────────────┐
│  GPRO Public API v2 (36 endpoints)                          │
│  https://gpro.net/{lang}/backend/api/v2/*                   │
└───────────────┬─────────────────────────────────────────────┘
                │ Bearer token (AES-256-GCM em gpro_connections)
                ▼
┌─────────────────────────────────────────────────────────────┐
│  src/lib/gpro/api.ts  (gproRequest — já existe)             │
│  + tipagem Zod por endpoint (novo: src/lib/gpro/schemas.ts) │
└───────────────┬─────────────────────────────────────────────┘
                ▼
┌─────────────────────────────────────────────────────────────┐
│  src/lib/gpro/sync.ts  (orquestrador — estender)            │
│  + sync por "perfil": básico / pré-corrida / pós-corrida    │
│  + orçamento de cota + cache versionado                     │
└───────────────┬─────────────────────────────────────────────┘
                ▼
┌─────────────────────────────────────────────────────────────┐
│  Mappers (src/lib/gpro/api-mappers.ts — estender)           │
│  + novos mappers: setup, replay, qualy, standings, mercado  │
└───────────────┬─────────────────────────────────────────────┘
                ▼
┌─────────────────────────────────────────────────────────────┐
│  Banco Turso (novas tabelas — ver §5)                       │
│  race_setups · race_replays · qualy_results · track_records │
│  standings_snapshots · market_drivers · sponsors …          │
└───────────────┬─────────────────────────────────────────────┘
                ▼
┌─────────────────────────────────────────────────────────────┐
│  Pages/Server Components (consumo)                          │
│  /estrategias · /corrida (nova) · /mercado · /grupo (nova)  │
└─────────────────────────────────────────────────────────────┘
```

**Princípios:**
1. **API oficial como fonte primária.** Extensão e JSON legado viram fallback opcional, depois removidos.
2. **Cache versionado por corrida** (temporada + nº corrida) para dados históricos.
3. **Sync por perfil** conforme o momento da corrida (economiza cota).
4. **Validação Zod** nas respostas antes de mapear.
5. **Graceful degradation** para endpoints de supporter (`NonSupResponse`).
6. **Token por usuário.** Cada usuário conecta e salva o **próprio** token (AES-256-GCM no banco).
   Não existe token único compartilhado no ambiente — o fallback `GPRO_API_TOKEN` foi removido.

---

## 5. Modelo de dados — novas tabelas

Todas em `src/db/schema.ts`, com migração Drizzle (`npm run db:migrate`).

### 5.1 `race_setups` — setup real da corrida (fonte: `RaceSetup`)
```ts
export const raceSetups = sqliteTable('race_setups', {
  id: text('id').primaryKey(),
  user_id: text('user_id').notNull().references(() => profiles.id, { onDelete: 'cascade' }),
  season: integer('season').notNull(),
  race_number: integer('race_number').notNull(),
  track_id: text('track_id').references(() => tracks.id, { onDelete: 'set null' }),
  set_fw_wing: integer('set_fw_wing'),
  set_rw_wing: integer('set_rw_wing'),
  set_engine: integer('set_engine'),
  set_brakes: integer('set_brakes'),
  set_gear: integer('set_gear'),
  set_susp: integer('set_susp'),
  start_fuel: integer('start_fuel'),
  fuel_stop_1: integer('fuel_stop_1'),
  fuel_stop_2: integer('fuel_stop_2'),
  fuel_stop_3: integer('fuel_stop_3'),
  fuel_stop_4: integer('fuel_stop_4'),
  fuel_stop_5: integer('fuel_stop_5'),
  start_tyres: text('start_tyres'),
  dry_tyres: text('dry_tyres'),
  wet_tyres: text('wet_tyres'),
  risk_overtake: integer('risk_overtake'),
  risk_block: integer('risk_block'),
  risk_clear_dry: integer('risk_clear_dry'),
  risk_clear_wet: integer('risk_clear_wet'),
  risk_tech_prob: integer('risk_tech_prob'),
  boost_lap_1: integer('boost_lap_1'),
  boost_lap_2: integer('boost_lap_2'),
  boost_lap_3: integer('boost_lap_3'),
  raw: text('raw', { mode: 'json' }).$type<Record<string, unknown>>(),
  synced_at: text('synced_at').notNull(),
  updated_at: text('updated_at').notNull()
}, table => [
  uniqueIndex('race_setups_user_season_race_unique').on(table.user_id, table.season, table.race_number)
])
```

### 5.2 `race_replays` — replay volta a volta (fonte: `RaceReplay`)
```ts
export const raceReplays = sqliteTable('race_replays', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  user_id: text('user_id').notNull().references(() => profiles.id, { onDelete: 'cascade' }),
  season: integer('season').notNull(),
  race_number: integer('race_number').notNull(),
  track_id: text('track_id').references(() => tracks.id, { onDelete: 'set null' }),
  group_name: text('group_name'),
  is_live: integer('is_live', { mode: 'boolean' }).notNull().default(false),
  laps: text('laps', { mode: 'json' }).$type<RaceReplayLap[]>().notNull(),
  weather: text('weather', { mode: 'json' }).$type<Record<string, unknown>>(),
  collected_at: text('collected_at').notNull()
}, table => [
  uniqueIndex('race_replays_user_season_race_unique').on(table.user_id, table.season, table.race_number),
  index('race_replays_collected_at_idx').on(table.collected_at)
])
```
> `RaceReplayLap` = `{ lapNb, managers: Record<managerId, ReplayManagerRow[]> }`. Os índices dos
> arrays seguem a documentação do OpenAPI (ver `gpro-public-api.yml` linha ~15247).

### 5.3 `qualy_results` — resultados de classificatório (fonte: `QualifyResults`)
```ts
export const qualyResults = sqliteTable('qualy_results', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  user_id: text('user_id').notNull().references(() => profiles.id, { onDelete: 'cascade' }),
  season: integer('season').notNull(),
  race_number: integer('race_number').notNull(),
  group_name: text('group_name'),
  track_id: text('track_id').references(() => tracks.id, { onDelete: 'set null' }),
  q1: text('q1', { mode: 'json' }).$type<QualyRow[]>(),
  q2: text('q2', { mode: 'json' }).$type<QualyRow[]>(),
  sg: text('sg', { mode: 'json' }).$type<QualyRow[]>(),
  collected_at: text('collected_at').notNull()
}, table => [
  uniqueIndex('qualy_results_user_season_race_unique').on(table.user_id, table.season, table.race_number)
])
```
> `QualyRow` = `{ name, pos, tyre, natCode, IDM, champs, lapTime, gap }`.

### 5.4 `track_records` — recordes de pista (fonte: `TrackProfile`)
```ts
export const trackRecords = sqliteTable('track_records', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  track_id: text('track_id').notNull().references(() => tracks.id, { onDelete: 'cascade' }),
  kind: text('kind').$type<'qualy' | 'race'>().notNull(),
  division: text('division'),          // allGroups | mas | pro | ama | roo
  lap_time: text('lap_time'),
  record_holder: text('record_holder'),
  country: text('country'),
  season_race: text('season_race'),
  date: text('date'),
  fetched_at: text('fetched_at').notNull()
}, table => [
  uniqueIndex('track_records_track_kind_division_unique').on(table.track_id, table.kind, table.division)
])
```

### 5.5 `standings_snapshots` — classificação (fonte: `Standings`)
```ts
export const standingsSnapshots = sqliteTable('standings_snapshots', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  user_id: text('user_id').notNull().references(() => profiles.id, { onDelete: 'cascade' }),
  season: integer('season').notNull(),
  group_name: text('group_name'),
  entries: text('entries', { mode: 'json' }).$type<StandingRow[]>().notNull(),
  collected_at: text('collected_at').notNull()
}, table => [
  uniqueIndex('standings_user_season_group_unique').on(table.user_id, table.season, table.group_name)
])
```

### 5.6 `market_drivers` / `market_tds` — mercado oficial (fonte: `AvailDrivers`/`AvailTDs`)
```ts
export const marketDrivers = sqliteTable('market_drivers', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  snapshot_id: text('snapshot_id').notNull(),   // agrupa uma "janela" de coleta
  gpro_id: integer('gpro_id').notNull(),
  name: text('name').notNull(),
  nationality: text('nationality'),
  age: integer('age'),
  weight_kg: real('weight_kg'),
  salary: integer('salary'),
  sign_fee: integer('sign_fee'),
  offers: integer('offers'),
  reputation: integer('reputation'),
  concentration: integer('concentration'),
  talent: integer('talent'),
  aggression: integer('aggression'),
  experience: integer('experience'),
  technical_knowledge: integer('technical_knowledge'),
  endurance: integer('endurance'),
  charisma: integer('charisma'),
  motivation: integer('motivation'),
  overall: integer('overall'),
  collected_at: text('collected_at').notNull()
}, table => [
  index('market_drivers_snapshot_idx').on(table.snapshot_id),
  index('market_drivers_overall_idx').on(table.overall)
])
// market_tds espelha com atributos de DT (leadership, mechanics, electronics, aerodynamics, pit…)
```

### 5.7 `gpro_api_cache` — evoluir para cache versionado
Hoje: `unique(user_id, endpoint_key)` → 1 linha por endpoint.
**Mudar para:** `unique(user_id, endpoint_key, season, race_number)` com `season`/`race_number`
`integer` (nullable para endpoints sem dimensão de corrida). Mantém compatibilidade com o
cache atual (preencher com `NULL`) e permite histórico por corrida.

### 5.8 Tabelas futuras (fase 2)
- `sponsors` (NegOverview / AvailSponsors / ManSponsors)
- `economy_history` (EconomyHistory)
- `staff_facilities` + `sf_history` (StaffAndFacilities / SFHistory)
- `history_tables` (History — 8 tipos)

---

## 6. Camada de integração — mudanças em `src/lib/gpro/`

### 6.1 `api.ts` — tipagem e validação
- Adicionar `src/lib/gpro/schemas.ts` com schemas Zod por endpoint (derivados do OpenAPI).
- Criar helpers tipados: `gproGetSetup`, `gproGetReplay`, `gproGetQualyResults`, etc.,
  que chamam `gproRequest` e validam com Zod antes de retornar.
- Tratar `NonSupResponse` (supporter) sem lançar erro — retornar `{ unsupported: true }`.

### 6.2 Novos mappers (`api-mappers.ts`)
| Mapper | Fonte | Destino |
|---|---|---|
| `mapGproSetup` | `RaceSetup` | `race_setups` |
| `mapGproReplay` | `RaceReplay` | `race_replays` |
| `mapGproQualyResults` | `QualifyResults` | `qualy_results` |
| `mapGproTrackProfile` | `TrackProfile` | `tracks` + `track_records` |
| `mapGproStandings` | `Standings` | `standings_snapshots` |
| `mapGproMarketDriver` | `AvailDrivers` | `market_drivers` |
| `mapGproMarketTD` | `AvailTDs` | `market_tds` |

### 6.3 `sync.ts` — sync por perfil
Substituir o sync "tudo de uma vez" por **perfis** conforme o momento:

| Perfil | Quando | Endpoints |
|---|---|---|
| `basic` | qualquer momento | `office`, `UpdateCar`, `DriProfile` |
| `pre_race` | antes da corrida | + `Practice`, `Testing`, `Qualify2`, `RaceSetup` |
| `post_race` | após a corrida | + `RaceReplay`, `QualifyResults`, `RaceSummary` |
| `market` | sob demanda | `AvailDrivers`, `AvailTDs`, `LastTransfers` |
| `group` | sob demanda | `Standings`, `MoneyLevels`, `ViewStaff` |
| `calendar` | início de temporada | `Calendar`, `TyreSuppliers` |

Cada perfil respeita o `MIN_QUOTA_RESERVE` (20) e registra em `gpro_sync_logs`.

### 6.4 Orçamento de cota
- Ler `apiRequestsRemaining` de `Menu`/`office` antes de cada sync.
- Calcular quantas chamadas cada perfil consome e **não iniciar** se a cota ficar < reserva.
- Priorizar endpoints por valor (setup/replay primeiro, depois stats).
- Exibir cota restante no card de conexão (já existe) + aviso quando faltar.

---

## 7. Fases de implementação

### FASE 0 — Conexão por usuário (pré-requisito multi-usuário) — ✅ CONCLUÍDA
**Objetivo:** garantir que cada usuário use o **SEU PRÓPRIO** token do GPRO, salvo no banco e
acessível diretamente pelo menu do usuário — removendo o token único do ambiente.

**Problema atual:** `getEnvGproToken()` (`src/lib/services/gpro-connection.ts:43`) faz fallback
para `GPRO_API_TOKEN` do env quando o usuário não tem conexão (`getGproToken()` retorna o token
do env se não houver linha em `gpro_connections`). Isso significa que **todos** os usuários sem
token pessoal herdam o manager do dono do ambiente. O `GproConnectionCard` tem o prop
`hasEnvToken` e um ramo "Conectado via ambiente" (`gpro-connection-card.tsx:265`) que incentiva
esse uso compartilhado.

**Mudanças (todas aplicadas):**
- [x] Remover `getEnvGproToken()` e o fallback em `getGproToken()` — sem conexão no banco,
      retorna `null` (usuário é obrigado a conectar o token dele).
- [x] Remover o prop `hasEnvToken` e o ramo "Conectado via ambiente" do `GproConnectionCard`
      (e os call-sites em dashboard e profile).
- [x] Remover `GPRO_API_TOKEN` do `.env.example` e do README. **Mantido** apenas
      `GPRO_TOKEN_ENC_KEY` (chave de criptografia, não token de usuário).
- [x] **Menu do usuário:** item "Conexão GPRO" no dropdown (`user-menu.tsx`) com indicador de
      status (● verde conectado / ● âmbar pendente / ● vermelho erro), ligando para `/account/gpro`.
      Estado descido de `layout.tsx` → `app-header.tsx` → `user-menu.tsx`.
- [x] **Página dedicada `/account/gpro`** (opção recomendada) com o `GproConnectionCard`.
      `/account/profile` ganhou só um atalho com status.
- [x] **Onboarding no dashboard:** novo `GproStatusBanner` (banner de status + link) substitui o
      card completo; ações de conectar/sync ficam em `/account/gpro`.
- **Critérios de aceite:** dois usuários diferentes, cada um com seu token, sincronizam seus
  próprios dados sem compartilhar nada; não existe mais nenhum caminho que use token do env;
  o item de conexão aparece no menu do usuário com status visível.
  **Verificado:** `tsc --noEmit` e `next build` passaram; rota `/account/gpro` registrada.

> **Nota:** `GPRO_TOKEN_ENC_KEY` **permanece** no env — é a chave AES-256-GCM usada para
> criptografar os tokens de **todos** os usuários no banco. Não é (e nunca foi) um token de
> usuário. O que sai é o `GPRO_API_TOKEN` (token de um manager específico).

### FASE 1 — Fundação (schema + cache + tipagem) — ✅ CONCLUÍDA
**Objetivo:** preparar a base sem quebrar o que existe.

**Ajustes vs. plano original** (o projeto evoluiu entre a redação do plano e a Fase 1):
- **Mercado já resolvido:** `gpro_market_cache` (GetMarketFile server-side, sem cota) substitui as
  tabelas `market_drivers`/`market_tds` — **criadas não**, conforme combinado.
- **Tracks + Calendar já integrados** (antes previstos para a Fase 4): `calendar.ts`, tipos
  `GproTracksResponse`/`GproCalendarResponse` e cache de 7d/24h no `gpro_api_cache`.
- **Cache versionado com sentinela `0`:** `season`/`race_number` são `NOT NULL DEFAULT 0` (não
  nullable) porque o SQLite trata NULL como distinto em índice único — `0` = "sem dimensão de
  corrida" (office, tracks, calendar). Linhas existentes preservadas em `(0, 0)`.

**Entregue:**
- [x] Tabelas `race_setups`, `race_replays`, `qualy_results`, `track_records`,
      `standings_snapshots` (mercado pulado — ver acima).
- [x] `gpro_api_cache` versionado: colunas `season`, `race_number` + índice único
      `(user_id, endpoint_key, season, race_number)`. Migração `0003_youthful_next_avengers.sql`.
- [x] `cacheGproPayload`/`getCachedGproPayload` ganharam `scope?: { season?, raceNumber? }`
      (default `0`); chamadas atuais seguem funcionando sem mudança.
- [x] `src/lib/gpro/schemas.ts`: schemas Zod **lenientes** (tudo opcional, `number|string`,
      detecta drift sem quebrar) para Menu, office, UpdateCar, DriProfile, Practice, Testing,
      Tracks, Calendar + **RaceSetup** (preparando a Fase 2).
- [x] `api.ts`: helper `gproRequestValidated<T>()` (faz `safeParse`, loga aviso e devolve dados
      brutos se não bater — nunca derruba o sync) + tipo `GproRaceSetupResponse` (derivado do schema).
- **Critérios de aceite:** `npm run db:migrate` ok ✅; `tsc --noEmit` e `next build` passaram ✅;
  sync atual inalterado ✅; 5 tabelas + colunas do cache verificadas no Turso ✅.

### FASE 2 — RaceSetup (setup real primeiro) — ✅ CONCLUÍDA
**Objetivo:** importar o setup real da corrida e exibi-lo.

**Decisão de escopo (combinada):** o app **não tem um "setup planejado" persistido** comparável ao
`RaceSetup` (`/estrategias` só sugere composto + nº de pits; `/planejamento` cuida de troca de
peças). Por isso a comparação "planejado vs. real" foi **adiada** para uma fase futura (quando
existir um setup planejado). Esta fase entrega o **setup real**: buscar, salvar e exibir.

**Entregue:**
- [x] Endpoint `RaceSetup` no sync (janela de pré-corrida, junto de Practice/Testing; pulado em
      fim de temporada; falha vira aviso, não quebra o sync). Cache bruto versionado em
      `gpro_api_cache` (`race_setup`, season/race).
- [x] Mapper `mapGproSetup` (`api-mappers.ts`): 30 colunas camelCase→snake_case, `string→number`
      e `''→null`. Testado em runtime com payload de exemplo.
- [x] `saveRaceSetup` (`user-data.ts`): upsert por `(user_id, season, race_number)` + payload
      bruto em `raw`.
- [x] **Nova página `/corrida`**: mostra o setup real agrupado (setup do carro, combustível e
      paradas, pneus, riscos, boosts, ajustes extras) + link no menu. Estado vazio orienta a
      sincronizar.
- [ ] Comparação "planejado vs. real" — **adiada** (falta modelar um "setup planejado").
- **Critérios de aceite:** `tsc --noEmit` e `next build` passaram ✅; rota `/corrida` registrada ✅;
      mapper validado em runtime ✅. (Sync real exige token do GPRO — validar em uso.)

### FASE 3 — RaceReplay (MVP: sua última corrida) — ✅ CONCLUÍDA (MVP)
**Objetivo:** importar o replay da última corrida e exibir os dados do próprio manager.

**Decisão de escopo (combinada):** MVP focado nos **dados do usuário** (posição, tempos, pits e
incidentes). Gráfico de tempo por volta, comparativo com rivais e "onde perdeu X segundos"
ficam para uma fase futura. A página `/telemetrias` (scraping de todos os managers) **não foi
alterada** — formatos de dado diferentes; revisão fica pra depois.

**Entregue:**
- [x] Endpoint `RaceReplay` no sync (última corrida concluída; independente do fim de temporada;
      falha vira aviso). Guardado em `race_replays` (upsert por user+season+race) com o
      `replayData` bruto + weather/blocking/is_live/group.
- [x] **Decoder** `src/lib/gpro/replay.ts`: traduz os arrays posicionais do GPRO (índices 0..11/23
      conforme OpenAPI ~linha 15247) em `ReplayLapEntry` por volta; `summarizeReplay` agrega
      (posição final, tempo total, pits, téc., erros, DNF). Tempos em ms; volta = delta do
      acumulado. Formatações reaproveitam `telemetry.ts`.
- [x] Seção **"Última corrida"** na página `/corrida`: card de resumo + tabela volta a volta
      (posição, tempo da volta, tempo total, incidentes: Pit/Téc./Pneu/Erro/Abandonou).
- [ ] Gráfico de tempo por volta, comparativo com rivais, "onde perdeu X segundos" — futuros.
- [ ] Substituir/augmentar `/telemetrias` — não feito (diferente origem de dados).
- **Critérios de aceite:** `tsc --noEmit` e `next build` passaram ✅; decoder testado em runtime
  com payload posicional sintético (tempos, pits, pneu, erro, resumo, casos nulos) ✅.
  (Sync real exige token do GPRO — validar em uso.)

### FASE 4 — TrackProfile + Calendar (automação de dados-base)
**Objetivo:** pistas e temporada automáticas.
- [ ] Endpoint `Tracks`/`TrackProfile` → atualizar `tracks` + gravar `track_records`.
- [ ] Endpoint `Calendar` → auto-gerar `seasons` + `season_races` (substitui `seed.ts`).
- [ ] Endpoint `TyreSuppliers` → influencia análise de pneu.
- [ ] Exibir recordes de pista nos planners de setup.
- **Critérios de aceite:** nova temporada criada via API; pistas com recordes visíveis.

### FASE 5 — Mercado oficial (AvailDrivers / AvailTDs)
**Objetivo:** mercado server-side, filtrável, sem extensão.
- [ ] Endpoints `AvailDrivers`/`AvailTDs` (com paginação e filtros) → `market_drivers`/`market_tds`.
- [ ] Endpoint `LastTransfers` → intel de transferências.
- [ ] Refatorar `/mercado` e `/mercado-dt` para consumir do banco (não localStorage).
- [ ] **Remover** dependência de `DriversMarket.json` e da extensão (manter fallback opcional).
- **Critérios de aceite:** mercado atualizado via API; filtros de skill/idade/salário/OA funcionam.

### FASE 6 — Contexto competitivo (classificação + classificatório) — ✅ CONCLUÍDA
**Objetivo:** benchmark contra o grupo.

**Decisão de escopo (combinada):** MVP focado na **classificação do grupo** (`Standings`); o
`QualifyResults` (classificatório) foi adicionado depois, a pedido. `QStandings`/`QualifyStats`/
`MoneyLevels`/`ViewStaff` ficam para uma fase futura.

**Entregue:**
- [x] Endpoint `Standings` no sync (classificação do grupo do token; independente do fim de
      temporada; falha vira aviso). Guardado em `standings_snapshots` (upsert por
      user+season+group) com o array de managers.
- [x] **Nova página `/grupo`:** card "Sua posição" (posição, pontos, manager) + tabela de
      classificação do grupo (pos, manager, país, pontos) com a linha do usuário destacada
      (match por `IDM` ↔ `gpro_connections.gpro_manager_id`) + link no menu.
- [x] Endpoint `QualifyResults` no sync (classificatório Q1/Q2/grid da última corrida; TTL 6h).
      Guardado em `qualy_results` (upsert por user+season+race). Exibido na seção "Última
      corrida" de `/corrida`: resumo da largada/Q2/Q1 do usuário + tabela do grid com a linha
      destacada (e aviso quando o usuário não participou). **Validado em sync real** (T113 C17,
      15 managers; tempos/já formatados pela API).
- [ ] `QStandings`/`QualifyStats` (análise de qualy) e `MoneyLevels`/`ViewStaff` (rivalidade) — futuro.
- **Critérios de aceite:** `tsc --noEmit` e `next build` passaram ✅; `/grupo` e `/corrida` ✅;
  classificação + classificatório visíveis ✅. Validado em sync real.

### FASE 7 — Sponsors, Economia e Histórico (MVP: módulo Sponsors) — ✅ CONCLUÍDA (MVP)
**Objetivo:** módulos novos de otimização.

**Descoberta:** ao contrário do que o plano supôs, os endpoints da Fase 7 (`NegOverview`,
`AvailSponsors`, `EconomyHistory`, `History`) **não exigem supporter** (o gate `NonSupResponse` só
aparece em `CCPHistory`/`SFHistory`/`RaceAnalysis`). Servem a toda a base; ainda assim erros são
tratados com aviso amigável.

**Decisão de escopo (combinada):** dos 3 módulos (sponsors/economia/histórico), MVP focado em
**Sponsors**. `EconomyHistory` e `History` ficam para fases futuras.

**Entregue:**
- [x] Sync: `NegOverview` (espaços de patrocínio do carro + negociações em andamento) e
      `AvailSponsors` (patrocinadores disponíveis do grupo) → cache em `gpro_api_cache`
      (`neg_overview`, `avail_sponsors`). Falha vira aviso, não quebra o sync.
- [x] **Nova página `/sponsors`:** "Seus patrocinadores" (espaços do carro, ocupados/vagos, com
      valor/corridas/satisfação), "Negociações em andamento" (progresso/prioridade/disputada) e
      "Patrocinadores disponíveis" (finanças/expectativas/reputação/negociação) + link no menu.
- [ ] `NegotiateSponsor` (perfil individual do patrocinador) e `ManSponsors` (rivais) — futuro.
- [ ] `EconomyHistory` (finanças) e `History` (multi-temporada) — futuros.
- **Critérios de aceite:** `tsc --noEmit` e `next build` passaram ✅; rota `/sponsors` registrada ✅;
  módulo de sponsors funcional (degradação graciosa sem sync). (Sync real exige token do GPRO.)

### FASE 8 — Refinamento do sistema
- [x] **Economia de cota no sync (TTL):** `RaceReplay` e `Standings` pulam a busca se já
      coletados há <6h (checam `race_replays`/`standings_snapshots`); `NegOverview`/`AvailSponsors`
      pulam se <12h (checam `gpro_api_cache`). `Tracks` (7d) e `Calendar` (24h) já tinham TTL.
      `office`/carro/piloto/treino/testes/setup seguem sempre frescos. Corta ~4 chamadas/sync
      quando os dados estão frescos. TTLs ajustáveis no topo de `sync.ts`.
- [ ] **Sync agendado** no fim de semana de corrida (usar `race-clock.ts` + `office.secondsLeft`).
- [ ] Testes unitários das fórmulas (`desgaste`, `durabilidade`, `pha`, `estrategias`, `consumo`…).
- [ ] Dashboard de cota + logs de sync mais ricos.
- [ ] Remover `abr-fgg-collector` e `DriversMarket.json` quando tudo migrar.
- [ ] Documentar endpoints no README.

---

## 8. Estratégia de cota e cache

### 8.1 Cota
- A API retorna `apiRequestsRemaining` em quase toda resposta.
- **Reserva mínima:** 20 chamadas (já implementado em `sync.ts`).
- **Por perfil:** estimar consumo antes de iniciar (ex.: `post_race` ≈ 4 chamadas).
- **Backoff:** se cota zerada, marcar `gpro_connections.status = 'quota_exceeded'` e avisar.

### 8.2 Cache
- **Cache bruto** (`gpro_api_cache`): versionado por `(user_id, endpoint_key, season, race_number)`.
- **Cache derivado** (tabelas de negócio): upsert por chave natural (user+season+race).
- **TTL lógico:** `post_race` não precisa re-buscar corrida já concluída; `pre_race` re-busca
  setup/clima até a corrida começar.

---

## 9. Riscos e considerações

| Risco | Mitigação |
|---|---|
| Cota limitada (token de supporter tem mais, mas tem limite) | Sync por perfil + reserva + cache agressivo |
| Endpoints de supporter (`CCPHistory`, `SFHistory`, `RaceAnalysis`) | Tratar `NonSupResponse`; esconder feature para não-supporter |
| `RaceReplay` é payload grande (array por volta × managers) | Armazenar JSON compactado; paginar na UI |
| Mudar `gpro_api_cache` quebra sync atual | Migração com colunas nullable + backfill |
| Remover extensão quebra usuários em transição | Manter fallback por 1 temporada; aviso na UI |
| next dev re-escreve `AGENTS.md` (regra do harness) | Commitar junto; verificar `generate-agent-files.js` |
| Índices do `RaceReplay` são posicionais (documentados no OpenAPI) | Mapper centralizado + testes com exemplo real do yml |

---

## 10. Referências

- **OpenAPI:** `dumps/gpro-public-api.yml` (3 MB, 36 endpoints, schemas completos com exemplos).
- **Schema principal de corrida:** `RaceReplayResponse` (linha ~15212), `RaceSetupResponse`
  (linha ~9851), `QualyResultsResponse` (linha ~83280), `TrackProfileResponse` (linha ~5505).
- **Código atual:** `src/lib/gpro/{api,sync,api-mappers,market,telemetry}.ts`,
  `src/db/schema.ts`, `src/lib/actions/gpro.ts`.
- **Extensão (a remover):** `abr-fgg-collector/`, `DriversMarket.json`.

---

## 11. Próximos passos imediatos

**Progresso:**
- ✅ **Fase 0** (token por usuário) — concluída e validada em uso.
- ✅ **Fase 1** (fundação: 5 tabelas + cache versionado + schemas Zod + helper validado) — concluída.
- ✅ **Fase 2** (RaceSetup → setup real em `/corrida`; comparação planejado×real adiada) — concluída.
- ✅ **Fase 3 (MVP)** (RaceReplay → decoder + "Última corrida" em `/corrida`; gráficos/rivais adiados) — concluída.
- ✅ **Fase 6** (Standings → `/grupo`; QualifyResults → classificatório em `/corrida`; rivalidade adiada) — concluída.
- ✅ **Fase 7 (MVP)** (Sponsors: `NegOverview`+`AvailSponsors` → página `/sponsors`; economia/histórico adiados) — concluída.
- 🟡 **Fase 4/5 (parcial):** `Tracks` + `Calendar` já integrados; mercado via `gpro_market_cache`
  (GetMarketFile) já resolvido — falta só `TrackProfile` (recordes) e avaliar `AvailDrivers/AvailTDs`.

**A seguir:**
1. **Fase 8** — refinamento: sync agendado, testes das fórmulas, remoção da extensão/`DriversMarket.json`.
2. (Futuro) `EconomyHistory` (finanças) e `History` (multi-temporada) — resto da Fase 7;
   `NegotiateSponsor`/`ManSponsors` (perfil/rivais de sponsors); `QStandings`/`QualifyStats` e
   `MoneyLevels`/`ViewStaff` (rivalidade) — resto da Fase 6; gráfico de tempo por volta +
   comparativo com rivais (Fase 3); "setup planejado" (Fase 2); `TrackProfile` (recordes).

> **Nota:** este arquivo vive em `dumps/` mas é rastreado pelo git (exceção `!/dumps/*.md`
> no `.gitignore`), enquanto os dados sensíveis (dumps do Supabase, yml de 3 MB) continuam ignorados.