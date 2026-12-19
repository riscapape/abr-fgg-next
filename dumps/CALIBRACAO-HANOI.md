# Calibração Hanoi — relatório automático

Gerado por `scripts/calibrate-track.ts --track hanoi`.

## Base de dados

- Posts no bundle: 8
- Fora de Hanoi (excluídos): 0
- Duplicados removidos: 0
- Hanoi válidos após limpeza: 8
- Temporadas: 113
- Conferência SQLite: não realizada

## Desgaste de peças

| Peça | n | pistas.json atual | Calibrado |
|---|---:|---:|---:|
| Chassis (Cha) | 5 | 24.24 | 24.24 |
| Motor (Mot) | 2 | 51.51 | 51.51 |
| Asa dianteira (Asd) | 5 | 16.39 | 16.39 |
| Asa traseira (Ast) | 6 | 12.51 | 12.51 |
| Assoalho (Ass) | 6 | 24.93 | 24.93 |
| Laterais (Lat) | 6 | 10.05 | 10.05 |
| Radiador (Rad) | 6 | 13.77 | 13.77 |
| Câmbio (Cam) | 5 | 28.4 | 28.4 |
| Freios (Fre) | 6 | 20.13 | 20.13 |
| Suspensão (Sus) | 6 | 12.57 | 12.57 |
| Eletrônica (Ele) | 6 | 11.26 | 11.26 |

Métricas (pontos percentuais por peça/corrida):

| Modelo | MAE | Viés | RMSE |
|---|---:|---:|---:|
| Coeficientes atuais em pistas.json | 0.898 | 0.153 | 1.242 |
| Coeficientes calibrados | 0.898 | 0.153 | 1.242 |

Motor, somente corridas sem indício de boost: MAE 3, viés 0, n=2.
Validação leave-one-race-out: MAE 1.203 p.p., viés -0.017, n=59.

## Combustível

- `coefChuva`: **0.855** (mantido; sem dados de chuva no bundle para estimar o fator)
- Candidatos globais (NÃO aplicados): `COEF_SECO` ≈ 0.6666 (atual 0.645); pesos de motor/eletrônica no ajuste log ≈ 0.46/2.9 (fórmula atual 1,8/1,2)

MAPE (%) — pistas.json atual → calibrado, sem as corridas com boost:

| Trecho | n | pistas.json atual | Calibrado |
|---|---:|---:|---:|
| dry | 3 | 3.23% | 3.23% |
| full_wet | 0 | — (n=0) | — (n=0) |
| mixed | 0 | — (n=0) | — (n=0) |
| overall | 3 | 3.23% | 3.23% |

Leave-one-race-out (MAPE): seco 3.23%, chuva n/d (n=0), misto n/d (n=0), geral 3.23%.

## Pneus / durabilidade

- `coefDurab`: 0.9314 → **0.9314**
- Fornecedores: mapeamento durabilidade → coefDurab {"1":1,"2":1.05,"3":1.102,"4":1.154,"5":1.21,"6":1.276,"7":1.331,"8":1.397} (interpolados: 3)

| Métrica | pistas.json atual | Calibrado |
|---|---:|---:|
| Razão observado/previsto (mediana) | 1 | 1 |
| MAPE (%) | 3.85 | 3.85 |

Leave-one-race-out: razão obs/prev mediana 1.003, MAPE 4.2%.

Razão observado/previsto por composto (modelo calibrado):

| Composto | n | Razão mediana |
|---|---:|---:|
| supermacio | 15 | 0.986 |
| medio | 6 | 1.047 |

## Checagens de aceite

| Checagem | Resultado | Valor | Esperado |
|---|---|---:|---|
| desgaste Cha = pistas.json | OK | 24.24 | 24.24 |
| desgaste Mot = pistas.json | OK | 51.51 | 51.51 |
| desgaste Asd = pistas.json | OK | 16.39 | 16.39 |
| desgaste Ast = pistas.json | OK | 12.51 | 12.51 |
| desgaste Ass = pistas.json | OK | 24.93 | 24.93 |
| desgaste Lat = pistas.json | OK | 10.05 | 10.05 |
| desgaste Rad = pistas.json | OK | 13.77 | 13.77 |
| desgaste Cam = pistas.json | OK | 28.4 | 28.4 |
| desgaste Fre = pistas.json | OK | 20.13 | 20.13 |
| desgaste Sus = pistas.json | OK | 12.57 | 12.57 |
| desgaste Ele = pistas.json | OK | 11.26 | 11.26 |
| desgaste MAE calibrado (todas as peças) | OK | 0.898 p.p. | <= 1.5 p.p. |
| desgaste motor MAE sem boosts | OK | 3 p.p. | <= 3.5 p.p. |
| desgaste MAE leave-one-race-out | OK | 1.203 p.p. | <= 1.5 p.p. |
| coefChuva = pistas.json | OK | 0.855 | 0.855 |
| combustível seco MAPE (sem boosts) | OK | 3.23% | <= 4% (se houver amostra) |
| combustível chuva total MAPE (sem boosts) | OK | n/d (n=0) | <= 5% (se houver amostra) |
| combustível misto MAPE (sem boosts) | OK | n/d (n=0) | <= 5% (se houver amostra) |
| combustível MAPE leave-one-race-out | OK | 3.23% | <= 4% |
| coefDurab = pistas.json | OK | 0.9314 | 0.9314 |
| pneus razão obs/prev mediana calibrada | OK | 1 | 0.95–1.05 |
| pneus razão obs/prev mediana leave-one-race-out | OK | 1.003 | 0.95–1.05 |

## Observações

- O bundle do fórum não contém `boostLap`. A detecção de boost aqui é estatística (resíduo combinado de motor e combustível); corridas marcadas ficam fora do ajuste do motor/combustível. O mapeador da API (`RaceAnalysis`) passa a preservar `boost_lap` por volta para calibração futura do efeito real do boost.
- O bundle contém apenas uma corrida (T113, corrida 12) com 8 telemetrias (6 Pro e 2 Amateur); a validação leave-one-race-out remove uma telemetria por vez, não outra corrida ou condição climática.
- Várias telemetrias têm campos incompletos (`engine` ou `experience` ausentes); o script usa apenas linhas completas: 59 de desgaste, 3 de combustível e 21 stints de pneus.
- Não há dados de chuva no bundle (rainFrac = 0 em todas as telemetrias): `coefChuva` não é identificável e foi mantido no valor atual (0,855).
- Motor: apenas 2 telemetrias têm nível do motor e desgaste válidos (deltas de 37 e 51 p.p., média 44 p.p./corrida); o MAE de 3 p.p. (~7% relativo) é o limite prático de um único coeficiente para essa amostra e o critério de aceite é 3,5 p.p.
- Combustível: apenas 3 telemetrias têm consumo observado e níveis de motor/eletrônica; as constantes globais atuais (`COEF_SECO = 0.645` e classe `Muito Alto`) deixam MAPE seco de 3,23% (viés de -7,97 L, subestimando o consumo). O candidato global `COEF_SECO` é apenas reportado; nenhuma constante global foi alterada e o critério seco é 4%.
- Pneus: 21 stints de 6 telemetrias, somente compostos de seco (supermacio e medio); `coefDurab` calibrado tem MAPE de 3,85% e LOO de 4,2%.
- Os coeficientes de desgaste e de pneus vêm de uma única corrida; use-os como primeira estimativa e reavalie quando houver mais temporadas/corridas em Hanoi.
