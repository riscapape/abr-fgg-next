# Plano de Calibração Contínua — Fórmulas de Setup e Desgaste

> **Documento de planejamento técnico.** Define como o app passa a aprender com os próprios
> dados sincronizados do GPRO para deixar as fórmulas de **setup** e **desgaste de peças**
> cada vez mais precisas, ciclo após ciclo.
>
> **Data:** 2026-12-18
> **Escopo:** `src/lib/gpro/formulas/` (setup + desgaste), sync GPRO, modelo de dados,
> painel de calibração. Não altera estratégias, pneus, consumo ou PHA (fora de escopo).
> **Relacionado:** `dumps/PLANO-IMPLEMENTACAO-GPRO-API.md` (Fase 8 — testes das fórmulas).

---

## 1. Sumário executivo

As fórmulas do app (desgaste de peças e setup do carro) usam **coeficientes hardcoded**
(comunidade/GPRO) e coeficientes por pista vindos de `data/pistas.json` → tabela `tracks`.
Eles funcionam, mas nunca foram validados contra os dados **reais** daquele usuário.

O app já sincroniza a verdade bruta do GPRO (`UpdateCar` = desgaste real das peças,
`RaceSetup` = setup real, `Practice` = voltas + comentários, `QualifyResults`, `RaceReplay`),
**mas não registra o que a fórmula previu** — a tabela `cars` é sobrescrita a cada sync e não
existe histórico antes/depois de corrida. Sem previsão salva, não há como comparar
"previsto × real" e refinar nada.

**Solução:** um loop de calibração contínua em 4 etapas:

```
┌────────────┐   ┌────────────┐   ┌────────────┐   ┌────────────┐
│  CAPTURAR  │ → │ OBSERVAR   │ → │ COMPARAR   │ → │ REFINAR    │
│ (pré-     │   │ (pós-      │   │ (erro por  │   │ (override  │
│  corrida) │   │  corrida)  │   │  pista×peça│   │  no banco) │
└────────────┘   └────────────┘   └────────────┘   └────────────┘
  fórmula prevê    UpdateCar       painel +         usuário aprova
  e grava inputs   mede delta      métricas         → override
```

A cada corrida completa o app ganha **1 par previsão×observação**. Em ~10–15 corridas já há
erro mensurável por pista; em uma temporada, coeficientes afinados por dados reais.

**Decisões de escopo (combinadas com o usuário):**

| Decisão | Escolha |
|---|---|
| Prioridade | Capturar desgaste **e** setup em paralelo; refinar desgaste primeiro (métrica limpa) |
| Onde vivem os coeficientes refinados | **Override no banco** — fórmulas leem por cima dos valores base; sem deploy, reversível |
| Como aplicar refinamentos | **Revisão primeiro** — painel de erro + botão "aplicar refinamento"; usuário decide |

---

## 2. Estado atual (inventário)

### 2.1 Fórmulas de desgaste — `src/lib/gpro/formulas/desgaste.ts`

| Função | O que faz | Coeficientes hardcoded |
|---|---|---|
| `driverCoef(driver)` | Redutor multiplicativo do desgaste pelo piloto | concentração `0.0008`, talento `0.0005`, experiência `0.0005` |
| `levelCoef(lvl)` | Polinômio grau 8 do nível da peça (÷ 10000) | coef_8…coef_0 (9 constantes) |
| `calculatePartWear(track, driver, car, suffix, risk)` | `ceil((coefDesgPista × (1 + risco × levelCoef(nível))) / driverCoef)` | coeficiente por pista vem da tabela `tracks` (`wear_chassis`…`wear_electronics`) |
| `calculatePartWearTest(...)` | Desgaste por volta em testes: `ceil(prev/volta × 10)/10/3.7` | divisor `3.7`, risco default `67` |
| `calculateAllWear(...)` | Todas as 11 peças de uma vez (`Cha Mot Asd Ast Ass Lat Rad Cam Fre Sus Ele`) | — |

Entradas: `TrackFormula` (coeficientes de desgaste da pista), `DriverFormula`, `CarFormula`
(níveis + desgaste), `risk` (risco técnico CT). Mapeamento peça→colunas em
`PART_SUFFIX_MAP` (`formulas/types.ts`).

### 2.2 Fórmulas de setup — `src/lib/gpro/formulas/setup.ts`

| Função | Estrutura | Entradas |
|---|---|---|
| `calculateWings` | `(setupPista + temp×coefClima + offset) × ((765−talento)/765) + níveis/desgaste das asas, chassi, underbody` | pista, clima, talento, níveis+desgaste |
| `calculateEngine` | `(setupPista + 30 + temp×coefClima + offset) × ((−605−exp)/−605) − 30 + 0.3×agressão + níveis/desgaste motor, radiador, eletrônica` | + experiência, agressão |
| `calculateBrakes` | `setupPista + temp×coef + offset − 0.5×talento + níveis/desgaste chassi, freios, eletrônica` | + talento |
| `calculateGearbox` | `setupPista + temp×coef + offset + 0.5×concentração + níveis/desgaste câmbio, eletrônica` | + concentração |
| `calculateSuspension` | `setupPista + temp×coef + offset(chuva: técnica×0.11−258) + 0.75×exp + 2×peso + níveis/desgaste chassi, underbody, sidepods, suspensão` | + peso, técnica |
| `fullSetup` | Agrupa as cinco | — |

Todas com `clampSetup` (0–999, arredonda). Coeficientes de clima (seco/chuva) hardcoded por peça.

### 2.3 Fórmulas relacionadas (fora do refino inicial, mas no caminho)

- `wing-split.ts` — fit do split ideal de asas a partir de voltas de treino.
- `asas.ts` — fit quadrático com 3 tentativas de tempo.
- `durabilidade.ts`, `consumo.ts`, `estrategias.ts` — pneus/estratégia (não entram nesta fase).
- `planejamento.ts` — preços de troca/rebaixamento de peça (usado pelo season planner).

### 2.4 Consumidores das fórmulas (impacto do refactor)

| Consumidor | Uso |
|---|---|
| `src/components/desgaste/wear-planner.tsx` | simulação de desgaste por corrida + por volta de teste |
| `src/components/planejamento/season-planner.tsx` | simulação da temporada com ações (troca/rebaixar) |
| `src/components/testes/testing-stints-table.tsx` | desgaste por stint de teste |
| `src/components/estrategias/strategy-planner.tsx` | alerta de combinação que não completa a corrida |
| `src/components/treinos/treinos-planner.tsx` | setup ideal/refinado por sessão (comentários de satisfação) |
| `src/app/(app)/testes/page.tsx` | planner de testes |

### 2.5 Dados já sincronizados (fontes de verdade)

| Fonte | Endpoint | Tabela destino | Observação |
|---|---|---|---|
| Desgaste real das peças | `UpdateCar` | `cars` | **Sobrescrito a cada sync** — sem histórico |
| Setup real da corrida | `RaceSetup` | `race_setups` | versionado por user+season+race ✅ |
| Voltas de treino + comentários | `Practice` | `race_data.practice_laps` | **JSON sobrescrito** — sem histórico |
| Classificatório | `QualifyResults` | `qualy_results` | versionado ✅ |
| Replay volta a volta | `RaceReplay` | `race_replays` | versionado ✅ |
| Risco CT planejado | — | `season_plan_races.risk` / `race_data.ct_risk` | usado como `risk` na fórmula |
| Coeficientes por pista | seed `data/pistas.json` | `tracks.wear_*`, `tracks.setup_*` | estáticos, nunca validados |

### 2.6 Pontos fracos identificados

1. **Sem histórico de previsões** — impossível comparar previsto × real hoje.
2. **`cars` sem snapshot por corrida** — o delta de desgaste de uma corrida não é recuperável.
3. **`practice_laps` sobrescrito** — sessões de treino antigas se perdem (prejudica o refino de setup).
4. **Coeficientes de pista não validados** — `tracks.wear_*` vêm de um JSON estático.
5. **Constantes globais hardcoded** — refinar `levelCoef`/`driverCoef` exigiria deploy.
6. **Sem testes das fórmulas** — item pendente da Fase 8 do plano da API; pré-requisito do refactor.

---

## 3. Loop de calibração — arquitetura

```
sync.ts (a cada sincronização)
  │
  ├─ office (seasonNb/raceNb/pista) + UpdateCar + DriProfile + risco
  │        │
  │        ▼  FASE A — CAPTURAR
  │   fullSetup() + calculateAllWear()  ──►  formula_predictions
  │   (snapshot dos inputs em JSON)          (previsão + inputs + versão)
  │
  ├─ Practice/Testing/RaceSetup ──────────►  setup_observations (append-only)
  │
  └─ corrida seguinte detectada (raceNb avançou)
           │
           ▼  FASE A — OBSERVAR
      UpdateCar novo − snapshot da previsão  ──►  formula_observations
      (delta real por peça; exclui peças trocadas; flag de ruído)
           │
           ▼  FASE B — COMPARAR
      /calibracao: razão real/prevista, MAE, MAPE por pista×peça
           │
           ▼  FASE C/D — REFINAR (revisão do usuário)
      botão "aplicar refinamento"  ──►  formula_constants (override)
           │
           ▼  FASE C — CONSUMO
      desgaste.ts/setup.ts leem overrides por cima dos valores base
```

**Princípios:**

1. **Fórmulas continuam puras** — sem I/O dentro de `setup.ts`/`desgaste.ts`; overrides são
   carregados 1× por request e passados como parâmetro opcional.
2. **Base como fallback** — sem override, comportamento idêntico ao atual.
3. **Usuário no comando** — refinamentos só entram em vigor após aprovação no painel.
4. **Rastreável** — cada previsão carrega `model_version`; cada override carrega
   `source`/`updated_at`/`notes` → reversível e auditável.

---

## 4. Modelo de dados — novas tabelas (`src/db/schema.ts` + migração Drizzle)

### 4.1 `formula_predictions` — o que a fórmula previu

```ts
export const formulaPredictions = sqliteTable('formula_predictions', {
  id: text('id').primaryKey(),
  user_id: text('user_id').notNull().references(() => profiles.id, { onDelete: 'cascade' }),
  season: integer('season').notNull(),
  race_number: integer('race_number').notNull(),
  track_id: text('track_id').references(() => tracks.id, { onDelete: 'set null' }),
  // Snapshot completo dos inputs no momento da previsão (JSON):
  // { car: { lvl/wear por peça }, driver: {...}, risk, temp, weather, modelVersion }
  inputs: text('inputs', { mode: 'json' }).$type<Record<string, unknown>>().notNull(),
  // Previsão (JSON): { wear: { Cha: n, Mot: n, ... }, setup: { wing, engine, brakes, gearbox, suspension } }
  prediction: text('prediction', { mode: 'json' }).$type<Record<string, unknown>>().notNull(),
  model_version: integer('model_version').notNull().default(1),
  created_at: text('created_at').notNull(),
  updated_at: text('updated_at').notNull()
}, table => [
  uniqueIndex('formula_predictions_user_season_race_unique').on(
    table.user_id, table.season, table.race_number
  )
])
```

- **Upsert por (user, season, race):** se o clima muda depois (Practice ainda não rodou),
  a previsão mais recente wins — a última antes da corrida é a que vale.
- `inputs.car` guarda o **estado do carro antes da corrida** → é a base do delta no pós-corrida,
  mesmo que a tabela `cars` já tenha sido sobrescrita.

### 4.2 `formula_observations` — o que aconteceu de verdade

```ts
export const formulaObservations = sqliteTable('formula_observations', {
  id: text('id').primaryKey(),
  user_id: text('user_id').notNull().references(() => profiles.id, { onDelete: 'cascade' }),
  season: integer('season').notNull(),
  race_number: integer('race_number').notNull(),   // corrida prevista que de fato rodou
  track_id: text('track_id').references(() => tracks.id, { onDelete: 'set null' }),
  prediction_id: text('prediction_id').references(() => formulaPredictions.id, { onDelete: 'set null' }),
  // Delta real por peça (JSON): { Cha: 12.3, Mot: 8.1, ... }
  wear_delta: text('wear_delta', { mode: 'json' }).$type<Record<string, number>>().notNull(),
  // Peças excluídas do delta (JSON): { "Mot": "replaced", "Fre": "downgraded" }
  excluded_parts: text('excluded_parts', { mode: 'json' }).$type<Record<string, string>>(),
  // Ruído conhecido (JSON): { test_stints: n, ambiguous: bool, censored_parts: [...] }
  noise: text('noise', { mode: 'json' }).$type<Record<string, unknown>>(),
  collected_at: text('collected_at').notNull()
}, table => [
  uniqueIndex('formula_observations_user_season_race_unique').on(
    table.user_id, table.season, table.race_number
  )
])
```

### 4.3 `formula_constants` — overrides de coeficientes

```ts
export const formulaConstants = sqliteTable('formula_constants', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  // 'global' = constante única (levelCoef, driverCoef…); 'track' = por pista
  scope: text('scope').$type<'global' | 'track'>().notNull(),
  track_id: text('track_id').references(() => tracks.id, { onDelete: 'cascade' }),
  // ex.: 'wear.driverCoef.concentration', 'wear.levelCoef.c5', 'wear.trackFactor.Fre'
  key: text('key').notNull(),
  value: real('value').notNull(),
  base_value: real('base_value').notNull(),        // valor original p/ reset/reversão
  source: text('source').$type<'base' | 'refined' | 'manual'>().notNull().default('refined'),
  notes: text('notes'),                            // ex.: "12 amostras, razão mediana 1.08"
  created_at: text('created_at').notNull(),
  updated_at: text('updated_at').notNull()
}, table => [
  uniqueIndex('formula_constants_scope_track_key_unique').on(
    table.scope, table.track_id, table.key
  )
])
```

> **Nota SQLite:** `track_id` NULL em índice único faz o SQLite tratar NULLs como distintos —
> mesma armadilha já enfrentada no `gpro_api_cache` (plano da API, §FASE 1). Usar sentinela
> `track_id = ''` ou `NOT NULL DEFAULT ''` para escopo global. Decidir na implementação.

### 4.4 `setup_observations` — histórico de sessões (append-only)

```ts
export const setupObservations = sqliteTable('setup_observations', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  user_id: text('user_id').notNull().references(() => profiles.id, { onDelete: 'cascade' }),
  season: integer('season').notNull(),
  race_number: integer('race_number').notNull(),
  track_id: text('track_id').references(() => tracks.id, { onDelete: 'set null' }),
  session: text('session').$type<'practice' | 'q1' | 'q2' | 'race'>().notNull(),
  // Voltas (JSON): [{ fw, rw, engine, brakes, gear, susp, tyre, netTime, comments }]
  laps: text('laps', { mode: 'json' }).$type<Record<string, unknown>[]>().notNull(),
  collected_at: text('collected_at').notNull()
}, table => [
  index('setup_observations_track_idx').on(table.track_id),
  uniqueIndex('setup_observations_user_season_race_session_unique').on(
    table.user_id, table.season, table.race_number, table.session
  )
])
```

- Resolve o problema 2.6.3: hoje `race_data.practice_laps` é sobrescrito; aqui o histórico
  persiste por (user, season, race, session).
- Mesma volta já coletada → upsert (re-sincronizar não duplica).

---

## 5. Captura e observação (Fase A) — `src/lib/gpro/sync.ts`

Novo módulo **`src/lib/services/calibration.ts`** com duas funções chamadas pelo sync:

### 5.1 `recordPrediction(userId, ctx)` — pré-corrida

Contexto disponível no fluxo atual do sync:

| Input | Fonte no sync |
|---|---|
| pista + coeficientes | `office.trackId` → `resolveTrackId` → `tracks` (via `mapTrack`) |
| carro (níveis + desgaste) | `UpdateCar` → `mapGproCar` |
| piloto | `DriProfile` → `mapGproDriver` |
| risco | `season_plan_races.risk` da corrida (planejado) → fallback `race_data.ct_risk` → fallback `0` |
| temperatura/clima | `Practice` (`mapGproWeather`); **se ainda desconhecido, assume seco** e o upsert corrige depois |

Ação: `fullSetup(params)` + `calculateAllWear(track, driver, car, risk)` → grava em
`formula_predictions` com snapshot dos inputs. **Falha da captura vira aviso, nunca quebra o sync**
(mesmo padrão dos outros endpoints).

### 5.2 `recordObservation(userId, prevPrediction, newCar)` — pós-corrida

Gatilho: o `raceNb` do office **avançou** em relação à corrida da previsão salva.

1. Delta por peça: `wear_depois − wear_antes` (do snapshot `inputs.car` da previsão).
2. **Peça com nível diferente** entre os dois estados → foi trocada/rebaixada no intervalo
   (compatível com `season_plan_races.actions`: `>0` troca, `<0` rebaixa) → **exclui do delta**
   e registra em `excluded_parts`.
3. **Corrida avançou mais de 1** entre os syncs → delta cobre 2+ corridas → marca
   `noise.ambiguous = true` e **exclui do refino** (não descartar: mantém para auditoria).
4. **Desgaste saturado em 100** (antes + previsto ≥ 100) → observado é censurado → marca em
   `noise.censored_parts` (eviza viés de "o desgaste real é menor que o previsto").
5. **Testes entre syncs** (Testing/stintsDone) → ruído somado ao desgaste da corrida → registra
   `noise.test_stints`; refinamento pode excluir ou ponderar essas amostras.
6. Sem previsão salva para aquela corrida (usuário não sincronizou antes) → **não há o que
   observar**; simples skip.

### 5.3 Captura de setup (paralela, mesma fase)

No bloco que já busca `Practice`/`QualifyResults`, gravar as voltas (setup usado + tempo +
comentários) em `setup_observations` — append-only por sessão. Reusa o parse já existente
(`mapGproPracticeLaps`).

### 5.4 Cold start

Previsões passadas **não são reconstruíveis** (o estado do carro pré-corrida não era guardado;
`gpro_api_cache` tem payloads de `car` versionados, mas sem pareamento confiável). A coleta
vale **a partir do primeiro sync após esta implementação**. Cada corrida completa gera 1 par.

---

## 6. Comparação + painel (Fase B) — `/calibracao`

### 6.1 Página nova `src/app/(app)/calibracao/page.tsx`

- Item de menu em `src/config/nav.ts` — grupo **Corrida**, após "Desgaste".
- **Seção Desgaste:** tabela por **pista × peça** (11 peças):
  - nº de amostras válidas (excluídas: ambiguous/censored/excluded)
  - razão média `real/previsto` e mediana
  - MAE e MAPE (desgaste previsto × observado)
  - tendência (últimas N amostras)
  - ação **"Aplicar refinamento"** (habilitada com amostras ≥ mínimo)
- **Seção Setup:** por pista — fórmula previu X, as voltas mais rápidas usaram Y; desvio por
  peça + comentários de satisfação agregados. Sem botão de aplicar nesta fase (apenas leitura).
- **Seção Overrides ativos:** lista de `formula_constants` com `source/updated_at/notes` e
  botão **"Restaurar base"**.

### 6.2 Server actions — `src/lib/actions/calibration.ts`

| Action | O que faz |
|---|---|
| `applyRefinement(trackId, partSuffix)` | Calcula fator de correção = **mediana das razões real/previsto** das últimas N amostras válidas (exclui censored/ambiguous/test) → grava `formula_constants` (scope `track`, key `wear.trackFactor.<suffix>`, `base_value` = coeficiente atual de `tracks.wear_*`) |
| `applyGlobalRefinement(key)` | Idem para constantes globais (`wear.driverCoef.*`, `wear.levelCoef.*`) — regressão simples quando houver amostras |
| `resetOverride(id)` | Remove o override (volta ao comportamento base) |

**Trava de amostras mínimas:** `MIN_SAMPLES = 5` por pista×peça (configurável no topo do
módulo). Abaixo disso, o botão fica desabilitado com o motivo visível.

### 6.3 Métricas

- Razão por amostra: `observado / previsto` (previsto com os inputs da época, **com** os
  overrides vigentes — medir sempre "o modelo atual vs. a realidade").
- MAE/MAPE agregados por pista e globais.
- Histórico simples: como o erro evolved ao longo das corridas (série por `collected_at`).

---

## 7. Fórmulas leem overrides (Fase C)

### 7.1 Mecânica

- Novo helper `src/lib/services/formula-overrides.ts`: `loadFormulaOverrides()` → carrega
  `formula_constants` 1× e devolve um resolvedor puro (`get(key, fallback)`).
- `desgaste.ts` e `setup.ts` ganham parâmetro **opcional** `overrides?`:
  - `calculatePartWear`: coeficiente de pista efetivo = `tracks.wear_* × override('wear.trackFactor.<suffix>')`
  - `driverCoef`: coeficientes de concentração/talento/experiência sobrepostos se existirem
  - `levelCoef`: coeficientes do polinômio sobrepostos se existirem
  - `setup.ts`: mesmos hooks por constante (clima, níveis, desgaste) quando quiser refinar
- **Sem override → caminho idêntico ao atual.** Consumidores (§2.4) não mudam na prática:
  só passam a repassar o resolvedor quando o chamarem com overrides.

### 7.2 Testes unitários (pré-requisito)

Item pendente da Fase 8 do plano da API — vira pré-requisito desta:

- `desgaste`: `driverCoef`, `levelCoef` (valores conhecidos), `calculatePartWear` (casos
  limítrofes: wear 0/100, risk 0/100, ceil), `calculatePartWearTest`, `calculateAllWear`.
- `setup`: as 5 fórmulas + `fullSetup` + `clampSetup` (0 e 999).
- Runner: o que o projeto já usar (verificar se há vitest/jest no `package.json`; se não,
  adicionar vitest — decisão na implementação).

### 7.3 Versionamento

- Constante `FORMULA_MODEL_VERSION` (integer) em `formulas/` — bump estrutural quando as
  fórmulas mudarem de forma (não quando overrides mudarem). Gravado em cada previsão.
- Overrides **não** bumpam a versão (são dados, versionados por `updated_at`).

---

## 8. Aprendizado de setup (Fase D — paralelo, mais lento)

Ground truth de setup é **indireto**: não existe "setup correto" absoluto; o proxy é tempo de
volta + comentários de satisfação ("Estou satisfeito com o ajuste do carro/peça X").

Ordem de maturidade:

1. **Captura** (Fase A) — `setup_observations` persiste histórico que hoje se perde.
2. **Exibição** (Fase B) — painel mostra viés por pista/peça: fórmula previu X, voltas rápidas
   usaram Y + satisfação agregada. Só leitura.
3. **Correção por pista** — quando houver amostras suficientes, o viés acumulado
   (mediana `usado − previsto` por peça/pista) vira override track-scoped sobre os valores
   base de `tracks.setup_*`. Botão no painel, mesma trava de revisão do usuário.
4. (Futuro, fora desta fase) — regressão multivariada por pista usando todas as sessões
   coletadas; integração com o refino por sessão do `treinos-planner` (que continua funcionando
   como está, agora com histórico persistido).

**Por que setup depois do desgaste:** desgaste tem verdade direta (medido no `UpdateCar`);
setup depende de interpretação de satisfação/tempo e acumula amostra mais devagar (precisa de
voltas, não só de corridas).

---

## 9. Guardrails

| Guardrail | Regra |
|---|---|
| Amostras mínimas | ≥ 5 observações válidas por pista×peça antes de habilitar refinamento |
| Reversibilidade | todo override guarda `base_value`; "Restaurar base" remove e volta ao comportamento atual |
| Auditabilidade | `source` + `notes` + `updated_at` em cada override; `model_version` em cada previsão |
| Amostras inválidas | `ambiguous` (2+ corridas), `censored` (saturou 100), peças trocadas → excluídas do refino, mantidas no banco |
| Falha nunca quebra sync | captura/observação seguem o padrão "aviso, não erro" do `sync.ts` |
| Multi-usuário | observações por usuário; fator refinado é **global** (física da pista) — agregado de todos os usuários; efeitos de piloto/carro já são modelados pela fórmula |
| Sem I/O nas fórmulas | resolvedor de overrides carregado fora e passado como parâmetro |

---

## 10. Riscos e considerações

| Risco | Mitigação |
|---|---|
| Usuário não sincroniza antes da corrida → sem previsão | skip silencioso; painel mostra "corridas sem previsão" para criar hábito |
| Sync espaçado (2+ corridas entre syncs) | flag `ambiguous`, excluído do refino |
| Troca/rebaixamento de peça no intervalo | comparação de níveis + `season_plan_races.actions`; peça excluída do delta |
| Testes entre syncs somam desgaste | `noise.test_stints` registrado; refinamento exclui/pondera |
| Desgaste capped em 100 (viés de censura) | `noise.censored_parts`; amostra censurada não conta para "real < previsto" |
| `Math.ceil` na fórmula → viés pequeno sistemático | aceito (desgaste é inteiro no GPRO); registrado nas notas do refinamento |
| Override corromper previsões | revisão humana + `base_value` + teste "sem override = comportamento atual" |
| `track_id` NULL em índice único (SQLite) | sentinela `''` para escopo global (mesma decisão do `gpro_api_cache`) |
| Refactor quebrar consumidores (§2.4) | testes unitários primeiro (Fase C, pré-requisito) |
| Coleta lenta (1 par/corrida/usuário) | painel meta explícito: ~10–15 corridas para primeiro sinal, 1 temporada para coeficientes estáveis |

---

## 11. Fases de implementação

### FASE A — Fundação: tabelas + captura — _pendente_
**Objetivo:** começar a coletar pares previsão×observação já no próximo sync.
- [ ] Migração Drizzle: `formula_predictions`, `formula_observations`, `formula_constants`,
      `setup_observations` (+ decisão sentinela `track_id` para escopo global).
- [ ] `src/lib/services/calibration.ts`: `recordPrediction` + `recordObservation` +
      `recordSetupObservation`.
- [ ] Integração no `sync.ts`: captura pré-corrida (após office/car/driver/risco),
      observação pós-corrida (gatilho `raceNb`), captura de sessões (Practice/Qualify).
- [ ] Falhas viram aviso, nunca derrubam o sync.
- **Critérios de aceite:** `npm run db:migrate` ok; `tsc --noEmit` e `next build` passaram;
  sync real grava 1 previsão por corrida e 1 observação após a corrida seguinte; peças
  trocadas ficam em `excluded_parts`.

### FASE B — Comparação + painel — _pendente_
**Objetivo:** erro visível e refinamento sob revisão.
- [ ] Queries de agregação (razão, MAE, MAPE por pista×peça; série temporal).
- [ ] Página `/calibracao` (desgaste + setup leitura + overrides ativos) + item no menu.
- [ ] Server actions `applyRefinement` / `applyGlobalRefinement` / `resetOverride` com trava
      `MIN_SAMPLES`.
- **Critérios de aceite:** com ≥1 par no banco, o painel mostra razão e MAE; botão aplica
      override só com amostras suficientes; "Restaurar base" reverte.

### FASE C — Fórmulas leem overrides — _pendente_
**Objetivo:** refinamentos entrarem em vigor sem deploy.
- [ ] Testes unitários de `desgaste.ts` e `setup.ts` (pré-requisito — Fase 8 do plano da API).
- [ ] `formula-overrides.ts` (resolvedor) + parâmetro opcional nas fórmulas.
- [ ] Garantir "sem override = comportamento idêntico" (teste).
- [ ] `FORMULA_MODEL_VERSION` + gravação nas previsões.
- **Critérios de aceite:** testes verdes; override de track factor muda a previsão do painel
  e dos planners; sem override, saída byte-idêntica à atual.

### FASE D — Setup: viés + correção por pista — _pendente_
**Objetivo:** fechar o loop do lado do setup.
- [ ] Seção setup no painel já entrega viés fórmula×usado (Fase B) — validar com dados reais.
- [ ] Correção por pista (mediana `usado − previsto`) com botão de aplicar (revisão).
- [ ] (Futuro) regressão multivariada por pista; integração treinos-planner.
- **Critérios de aceite:** com amostras, o painel sugere correção por peça/pista; aplicar
  muda o `fullSetup` seguinte.

### FASE E — Refinamento contínuo (recorrência, não fase única)
- [ ] Revisar painel a cada temporada: erros que persistem → revisar constantes globais
      (`levelCoef`, `driverCoef`) ou a estrutura da fórmula.
- [ ] Estender o mesmo loop a durabilidade/consumo/estratégias (mesmas tabelas, novos keys).
- [ ] Avaliar agregação multi-usuário dos fatores de pista (todos os tokens conectados).

---

## 12. Próximos passos imediatos

1. **Fase A** — migração + `calibration.ts` + integração no sync (começar a coletar já).
2. **Fase C (testes)** — cobertura das fórmulas antes de qualquer refactor (pré-requisito).
3. **Fase B** — painel `/calibracao` + ações de refinamento.
4. **Fase C (overrides)** — fórmulas passando a ler `formula_constants`.
5. **Fase D** — viés de setup no painel; correção por pista quando houver amostra.

> **Nota:** este arquivo vive em `dumps/` mas é rastreado pelo git (exceção `!/dumps/*.md`
> no `.gitignore`), no mesmo padrão do `PLANO-IMPLEMENTACAO-GPRO-API.md`.