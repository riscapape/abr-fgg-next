# Calibração de setup — Hanoi

Gerado por `scripts/calibrate-setup.ts`.

## Base de dados

- Bundle: `/tmp/opencode/forum-setups-hanoi-manual.json`
- posts: 3
- observacoes: 2
- posts_com_dt: 0
- seasons: 113
- grupos: Amateur, Pro
- formatos: toolkit

## Temperatura

- Treino: **7 °C** (informada via --temp)
- Clima: **seco** (os posts não informam chuva).

Sensibilidade do coeficiente por erro de temperatura (±5 °C):

| Peça | Deslocamento por ±5 °C |
|---|---:|
| Asas | +28.75 |
| Motor | -15 |
| Freios | +30 |
| Câmbio | -20 |
| Suspensão | -30 |

## Coeficientes por peça

| Peça | n | Mediana calibrada | Mín–Máx | pistas.json atual | Δ | Dispersão LOO |
|---|---:|---:|---:|---:|---:|---:|
| Asas | 2 | 230.71 | 228.52 – 232.91 | 0 | +230.71 | 4.39 |
| Motor | 2 | 670.9 | 667.97 – 673.83 | 0 | +670.9 | 5.86 |
| Freios | 2 | 668.7 | 651.86 – 685.55 | 0 | +668.7 | 33.69 |
| Câmbio | 2 | 739.38 | 738.28 – 740.48 | 0 | +739.38 | 2.2 |
| Suspensão | 2 | 346.8 | 340.58 – 353.03 | 0 | +346.8 | 12.45 |

## Split de asas (diagnóstico)

- Mediana do split (FWg − RWg)/2 da volta mais rápida: **0** (n=2). Comparar com `setupSplit` da pista.

## coefPneu (tracks.tire_coef)

Nenhum par de voltas com o mesmo setup e compostos diferentes nas voltas de treino — não há como estimar o coeficiente a partir deste bundle.

## Observações

- Clima tratado como seco; posts com chuva contaminariam os coeficientes (não são identificados no post).
- 1 post(s) descartados por terem diretor técnico contratado: o ajuste calculado da ferramenta do post embute o ZS do DT por peça e a fórmula de setup do app não tem termo de DT (--with-dt os inclui).
- Ajuste observado sempre das voltas de treino (ajuste calculado da ferramenta do post; na falta, a volta mais rápida). O setup de corrida/Q1/Q2 é ignorado.
- Origem do ajuste: "calculated" = ajuste calculado da ferramenta do post (resumo das voltas de treino); "fastest-lap" = volta de treino mais rápida (posts sem ajuste calculado).

## Observações por post

| Post | Piloto | Origem | T (°C) | DT | Asas | Motor | Freios | Câmbio | Suspensão |
|---|---|---|---:|---|---:|---:|---:|---:|---:|
| 568375 | Paul Patrick | calculated | 7 | — | 232.91 | 673.83 | 685.55 | 738.28 | 340.58 |
| 568398 | Greg Barilla | calculated | 7 | — | 228.52 | 667.97 | 651.86 | 740.48 | 353.03 |
