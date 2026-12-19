# Calibração Losail — relatório automático

Gerado por `scripts/calibrate-track.ts --track losail`.

## Base de dados

- Posts no bundle: 125
- Fora de Losail/Lusail (excluídos): 1
- Duplicados removidos: 2
- Losail válidos após limpeza: 122
- Temporadas: 95, 98, 102, 104, 107, 109, 111, 113
- Conferência SQLite: não realizada

## Desgaste de peças

| Peça | n | pistas.json atual | Calibrado |
|---|---:|---:|---:|
| Chassis (Cha) | 107 | 21.25 | 21.25 |
| Motor (Mot) | 107 | 21.04 | 21.04 |
| Asa dianteira (Asd) | 112 | 15.84 | 15.84 |
| Asa traseira (Ast) | 112 | 16.82 | 16.82 |
| Assoalho (Ass) | 113 | 14.6 | 14.6 |
| Laterais (Lat) | 114 | 8.37 | 8.37 |
| Radiador (Rad) | 112 | 17.76 | 17.76 |
| Câmbio (Cam) | 109 | 20.01 | 20.01 |
| Freios (Fre) | 113 | 23.88 | 23.88 |
| Suspensão (Sus) | 115 | 11.86 | 11.86 |
| Eletrônica (Ele) | 117 | 10.61 | 10.61 |

Métricas (pontos percentuais por peça/corrida):

| Modelo | MAE | Viés | RMSE |
|---|---:|---:|---:|
| Coeficientes atuais em pistas.json | 1.102 | -0.184 | 1.634 |
| Coeficientes calibrados | 1.102 | -0.184 | 1.634 |

Motor, somente corridas sem indício de boost: MAE 1.236, viés -0.104, n=106.
Validação leave-one-race-out: MAE 1.127 p.p., viés -0.186, n=1231.

Corridas marcadas como suspeitas de boost e excluídas do ajuste do motor e do combustível:

- Post 563147 (T104, Amateur): motor 37 p.p. (1.51x o fator da corrida), resíduo de combustível 14.01%

## Combustível

- `coefChuva`: 0.698 → **0.698** (ajuste linear por fração de chuva: 1 + (-0.302)·rainFrac)
- Candidatos globais (NÃO aplicados): `COEF_SECO` ≈ 0.6531 (atual 0.645); pesos de motor/eletrônica no ajuste log ≈ 1.72/1.9 (fórmula atual 1,8/1,2)

MAPE (%) — pistas.json atual → calibrado, sem as corridas com boost:

| Trecho | n | pistas.json atual | Calibrado |
|---|---:|---:|---:|
| dry | 41 | 2.14% | 2.14% |
| full_wet | 22 | 1.94% | 1.94% |
| mixed | 46 | 2.33% | 2.33% |
| overall | 109 | 2.18% | 2.18% |

Leave-one-race-out (MAPE): seco 2.14%, chuva 2.01%, misto 2.33%, geral 2.19%.

## Pneus / durabilidade

- `coefDurab`: 0.9259 → **0.9259**
- Fornecedores: mapeamento durabilidade → coefDurab {"1":1,"2":1.05,"3":1.102,"4":1.154,"5":1.21,"6":1.276,"7":1.331,"8":1.397} (interpolados: 3)

| Métrica | pistas.json atual | Calibrado |
|---|---:|---:|
| Razão observado/previsto (mediana) | 1 | 1 |
| MAPE (%) | 26.5 | 26.5 |

Leave-one-race-out: razão obs/prev mediana 1, MAPE 26.57%.

Razão observado/previsto por composto (modelo calibrado):

| Composto | n | Razão mediana |
|---|---:|---:|
| supermacio | 131 | 1.019 |
| chuva | 109 | 0.924 |
| macio | 75 | 1.01 |
| medio | 23 | 1.03 |
| duro | 17 | 1.051 |

## Checagens de aceite

| Checagem | Resultado | Valor | Esperado |
|---|---|---:|---|
| desgaste Cha = pistas.json | OK | 21.25 | 21.25 |
| desgaste Mot = pistas.json | OK | 21.04 | 21.04 |
| desgaste Asd = pistas.json | OK | 15.84 | 15.84 |
| desgaste Ast = pistas.json | OK | 16.82 | 16.82 |
| desgaste Ass = pistas.json | OK | 14.6 | 14.6 |
| desgaste Lat = pistas.json | OK | 8.37 | 8.37 |
| desgaste Rad = pistas.json | OK | 17.76 | 17.76 |
| desgaste Cam = pistas.json | OK | 20.01 | 20.01 |
| desgaste Fre = pistas.json | OK | 23.88 | 23.88 |
| desgaste Sus = pistas.json | OK | 11.86 | 11.86 |
| desgaste Ele = pistas.json | OK | 10.61 | 10.61 |
| desgaste MAE calibrado (todas as peças) | OK | 1.102 p.p. | <= 1.5 p.p. |
| desgaste motor MAE sem boosts | OK | 1.236 p.p. | <= 1.5 p.p. |
| desgaste MAE leave-one-race-out | OK | 1.127 p.p. | <= 1.5 p.p. |
| coefChuva = pistas.json | OK | 0.698 | 0.698 |
| combustível seco MAPE (sem boosts) | OK | 2.14% | <= 3% (se houver amostra) |
| combustível chuva total MAPE (sem boosts) | OK | 1.94% | <= 5% (se houver amostra) |
| combustível misto MAPE (sem boosts) | OK | 2.33% | <= 5% (se houver amostra) |
| combustível MAPE leave-one-race-out | OK | 2.19% | <= 4% |
| coefDurab = pistas.json | OK | 0.9259 | 0.9259 |
| pneus razão obs/prev mediana calibrada | OK | 1 | 0.95–1.05 |
| pneus razão obs/prev mediana leave-one-race-out | OK | 1 | 0.95–1.05 |

## Observações

- O bundle do fórum não contém `boostLap`. A detecção de boost aqui é estatística (resíduo combinado de motor e combustível); corridas marcadas ficam fora do ajuste do motor/combustível. O mapeador da API (`RaceAnalysis`) passa a preservar `boost_lap` por volta para calibração futura do efeito real do boost.
