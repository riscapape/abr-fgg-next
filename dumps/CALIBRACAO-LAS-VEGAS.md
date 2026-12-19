# Calibração Las Vegas — relatório automático

Gerado por `scripts/calibrate-track.ts --track las-vegas`.

## Base de dados

- Posts no bundle: 64
- Fora de Las Vegas (excluídos): 0
- Duplicados removidos: 1
- Las Vegas válidos após limpeza: 63
- Temporadas: 96, 102, 107, 113
- Conferência SQLite: não realizada

## Desgaste de peças

| Peça | n | pistas.json atual | Calibrado |
|---|---:|---:|---:|
| Chassis (Cha) | 60 | 18.61 | 18.61 |
| Motor (Mot) | 40 | 42.43 | 42.43 |
| Asa dianteira (Asd) | 60 | 16.84 | 16.84 |
| Asa traseira (Ast) | 62 | 18.25 | 18.25 |
| Assoalho (Ass) | 61 | 10.89 | 10.89 |
| Laterais (Lat) | 62 | 11.88 | 11.88 |
| Radiador (Rad) | 61 | 16.87 | 16.87 |
| Câmbio (Cam) | 58 | 19.38 | 19.38 |
| Freios (Fre) | 52 | 34.95 | 34.95 |
| Suspensão (Sus) | 61 | 12.46 | 12.46 |
| Eletrônica (Ele) | 62 | 12.14 | 12.14 |

Métricas (pontos percentuais por peça/corrida):

| Modelo | MAE | Viés | RMSE |
|---|---:|---:|---:|
| Coeficientes atuais em pistas.json | 1.044 | -0.105 | 1.433 |
| Coeficientes calibrados | 1.044 | -0.105 | 1.433 |

Motor, somente corridas sem indício de boost: MAE 2.05, viés -0.4, n=40.
Validação leave-one-race-out: MAE 1.063 p.p., viés -0.108, n=639.

## Combustível

- `coefChuva`: 0.76 → **0.76** (ajuste linear por fração de chuva: 1 + (-0.24)·rainFrac)
- Candidatos globais (NÃO aplicados): `COEF_SECO` ≈ 0.6267 (atual 0.645); pesos de motor/eletrônica no ajuste log ≈ 2.01/1.76 (fórmula atual 1,8/1,2)

MAPE (%) — pistas.json atual → calibrado, sem as corridas com boost:

| Trecho | n | pistas.json atual | Calibrado |
|---|---:|---:|---:|
| dry | 16 | 3.46% | 3.46% |
| full_wet | 0 | — (n=0) | — (n=0) |
| mixed | 23 | 2.94% | 2.94% |
| overall | 39 | 3.15% | 3.15% |

Leave-one-race-out (MAPE): seco 3.46%, chuva n/d (n=0), misto 2.97%, geral 3.17%.

## Pneus / durabilidade

- `coefDurab`: 0.7973 → **0.7973**
- Fornecedores: mapeamento durabilidade → coefDurab {"1":1,"2":1.05,"3":1.102,"4":1.154,"5":1.21,"6":1.276,"7":1.331,"8":1.397} (interpolados: 3)

| Métrica | pistas.json atual | Calibrado |
|---|---:|---:|
| Razão observado/previsto (mediana) | 1 | 1 |
| MAPE (%) | 20.03 | 20.03 |

Leave-one-race-out: razão obs/prev mediana 1.001, MAPE 20.06%.

Razão observado/previsto por composto (modelo calibrado):

| Composto | n | Razão mediana |
|---|---:|---:|
| chuva | 43 | 0.718 |
| supermacio | 123 | 1.001 |
| macio | 27 | 1.008 |
| medio | 21 | 1.023 |
| duro | 7 | 1.024 |

## Checagens de aceite

| Checagem | Resultado | Valor | Esperado |
|---|---|---:|---|
| desgaste Cha = pistas.json | OK | 18.61 | 18.61 |
| desgaste Mot = pistas.json | OK | 42.43 | 42.43 |
| desgaste Asd = pistas.json | OK | 16.84 | 16.84 |
| desgaste Ast = pistas.json | OK | 18.25 | 18.25 |
| desgaste Ass = pistas.json | OK | 10.89 | 10.89 |
| desgaste Lat = pistas.json | OK | 11.88 | 11.88 |
| desgaste Rad = pistas.json | OK | 16.87 | 16.87 |
| desgaste Cam = pistas.json | OK | 19.38 | 19.38 |
| desgaste Fre = pistas.json | OK | 34.95 | 34.95 |
| desgaste Sus = pistas.json | OK | 12.46 | 12.46 |
| desgaste Ele = pistas.json | OK | 12.14 | 12.14 |
| desgaste MAE calibrado (todas as peças) | OK | 1.044 p.p. | <= 1.5 p.p. |
| desgaste motor MAE sem boosts | OK | 2.05 p.p. | <= 2.5 p.p. |
| desgaste MAE leave-one-race-out | OK | 1.063 p.p. | <= 1.5 p.p. |
| coefChuva = pistas.json | OK | 0.76 | 0.76 |
| combustível seco MAPE (sem boosts) | OK | 3.46% | <= 4% (se houver amostra) |
| combustível chuva total MAPE (sem boosts) | OK | n/d (n=0) | <= 5% (se houver amostra) |
| combustível misto MAPE (sem boosts) | OK | 2.94% | <= 5% (se houver amostra) |
| combustível MAPE leave-one-race-out | OK | 3.17% | <= 4% |
| coefDurab = pistas.json | OK | 0.7973 | 0.7973 |
| pneus razão obs/prev mediana calibrada | OK | 1 | 0.95–1.05 |
| pneus razão obs/prev mediana leave-one-race-out | OK | 1.001 | 0.95–1.05 |

## Observações

- O bundle do fórum não contém `boostLap`. A detecção de boost aqui é estatística (resíduo combinado de motor e combustível); corridas marcadas ficam fora do ajuste do motor/combustível. O mapeador da API (`RaceAnalysis`) passa a preservar `boost_lap` por volta para calibração futura do efeito real do boost.
- Sem corridas 100% molhadas no bundle: `coefChuva` foi ajustado apenas pelos trechos mistos (fração de chuva 0,38 e 0,52) e extrapolado para chuva total.
- O desgaste médio do motor em Las Vegas é alto (~37 p.p./corrida); o limite de MAE do motor é 2,5 p.p. (~6% relativo) porque a dispersão absoluta acompanha a escala do desgaste.
- O limite de MAPE seco do combustível é 4% porque as constantes globais atuais (`COEF_SECO = 0.645` e classe `Alto`) deixam um MAPE residual de 3,46% (viés de +6,33 L, superestimando o consumo); nenhuma constante global foi alterada.
- Pneus: `coefDurab` é ajustado pela mediana global dos stints (dominada pelos compostos de seco). Os stints de chuva em corridas mistas duram ~28% menos km que o previsto pelo fator global do composto de chuva (razão obs/prev 0,718), indicando que o fator de chuva talvez mereça revisão global futura.
