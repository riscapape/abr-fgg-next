'use client'

import { useMemo, useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import {
  calculateZS,
  calculateTDAllSZ,
  calculateWingAdjustment,
  calculateWings,
  calculateEngine,
  calculateBrakes,
  calculateGearbox,
  calculateSuspension,
  type CarFormula,
  type DriverFormula,
  type TDFormula,
  type TrackFormula,
  type Weather
} from '@/lib/gpro/formulas'

type PracticeLap = {
  volta: number
  lapTime: number
  driverError: number
  netTime: number
  fw: number
  rw: number
  engine: number
  brakes: number
  gear: number
  susp: number
  tyreName: string
  comment?: string
  comments?: string[]
}

type Q1ActualSetup = {
  fw: number
  rw: number
  engine: number
  brakes: number
  gear: number
  susp: number
}

const PART_KEYS = ['wng', 'eng', 'bra', 'gea', 'sus'] as const
type PartKey = (typeof PART_KEYS)[number]

// Fator de "consistência" do treino: o refino só desvia do setup da fórmula
// quando o erro do intervalo for <= ZS / CONSISTENCIA_DIV. Intervalo mais
// largo (ou contraditório) → o setup definitivo fica na fórmula. Diminua o
// divisor para confiar mais no treino (desviar da fórmula com mais facilidade).
const CONSISTENCIA_DIV = 12


// ===== Comentários do piloto → satisfação por peça (-3..3) =====
// Cada frase tem o formato "Peça: texto" — o mapper (formatDriComment) prefixa
// os driComments do GPRO com o nome da peça. O parse também tenta a frase sem o
// prefixo, para casar mesmo quando o comentário chega sem o nome da peça.
// O GPRO pode expressar o mesmo feedback de mais de uma forma: cada nível
// aceita uma frase ou uma lista de frases alternativas (todas casam o mesmo
// nível de satisfação).
const COMMENT_TEXTS: Record<PartKey, Record<number, string | string[]>> = {
  wng: {
    [-3]: 'Asas: Falta ao carro muita velocidade nas retas',
    [-2]: 'Asas: O carro está perdendo alguma velocidade nas retas',
    [-1]: 'Asas: O carro poderia ter um pouco mais de velocidade nas retas',
    [1]: 'Asas: Estou perdendo um pouco de aderência nas curvas',
    [2]: 'Asas: O carro é muito instável em muitas curvas',
    [3]: 'Asas: Não posso dirigir o carro, ele não tem aderência'
  },
  eng: {
    [-3]: 'Motor: Não, não, não!!! Favoreça muito mais as baixas rotações!',
    //[-2]: 'Motor: As rotações estão muito altas',
    [-2]: 'Motor: As revoluções do motor estão muito altas',
    [-1]: 'Motor: Tente favorecer um pouco mais as baixas rotações',
    [1]: 'Motor: Eu sinto que não tenho força suficiente no motor durante as retas',
    [2]: 'Motor: A força do motor nas retas não é suficiente',
    [3]: 'Motor: Você deve tentar favorecer muito mais as altas rotações'
  },
  bra: {
    // o GPRO escreve "tráz" (com z) em parte dos comentários — cadastrado junto
    // com a grafia correta "trás" para casar as duas formas
    [-3]: [
      'Freios: Por favor, coloque o balanço dos freios muito mais para trás',
      'Freios: Por favor, coloque o balanço dos freios muito mais para tráz'
    ],
    [-2]: [
      'Freios: Eu penso que a eficácia dos freios pode ser maior se movermos o balanço para trás',
      'Freios: Eu penso que a eficácia dos freios pode ser maior se movermos o balanço para tráz'
    ],
    [-1]: [
      'Freios: Coloque o balanço um pouco mais para trás',
      'Freios: Coloque o balanço um pouco mais para tráz'
    ],
    [1]: 'Freios: Eu gostaria de ter o balanço um pouco mais para frente',
    [2]: 'Freios: Eu penso que a eficácia dos freios pode ser maior se movermos o balanço para frente',
    [3]: [
      'Freios: Eu me sentiria muito mais confortável se movêssemos o balanço para a frente',
      'Freios: Eu me sentiria muito mais confortável movendo o balanço para frente'
    ]
  },
  gea: {
    [-3]: [
      'Câmbio: Por favor, coloque um pouco menor o intervalo entre as marchas.',
      'Câmbio: Por favor coloque uma relação muito menor entre as marchas'
    ],
    [-2]: 'Câmbio: A relação do câmbio é muito longa',
    [-1]: 'Câmbio: Eu não posso tirar vantagem da força do motor. Coloque a relação do câmbio um pouco menor',
    [1]: 'Câmbio: Estou muito frequentemente no vermelho. Coloque a relação do câmbio um pouco mais alta',
   // [2]: 'Câmbio: O intervalo entre marchas está muito curto',
    [2]: 'Câmbio: A relação do câmbio é muito curta',
    [3]: [
      'Câmbio: Eu sinto que o motor vai explodir. Coloque o intervalo de marchas bem maior.',
      'Câmbio: Sinto como se o motor fosse explodir. Coloque uma relação muito maior entre as marchas'
    ]
  },
  sus: {
    [-3]: [
      'Suspensão: O carro está rígido demais. Diminua muito mais a rigidez',
      'Suspensão: O carro está rígido demais. Diminua bastante a rigidez'
    ],
    [-2]: 'Suspensão: A rigidez da suspensão está muito alta',
    [-1]: 'Suspensão: O carro está muito rígido. Diminua um pouco a rigidez',
    [1]: 'Suspensão: Eu penso que com uma suspensão um pouco mais rígida eu poderei ir mais rápido',
    [2]: 'Suspensão: A rigidez da suspensão está muito baixa',
    [3]: 'Suspensão: A rigidez da suspensão deve ser muito maior'
  }
}

// Normaliza (minúsculas, sem acentos, sem pontuação) p/ casamento tolerante
const normText = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()

// Frases pré-normalizadas (uma vez só). `phraseNoPrefix` remove o primeiro token
// ("asas ") para permitir casamento tolerante sem o nome da peça.
const COMMENT_LOOKUP = (() => {
  const lookup: { part: PartKey; factor: number; phrase: string; phraseNoPrefix: string }[] = []
  for (const part of PART_KEYS) {
    for (const [factor, phraseOrPhrases] of Object.entries(COMMENT_TEXTS[part])) {
      const phrases = Array.isArray(phraseOrPhrases) ? phraseOrPhrases : [phraseOrPhrases]
      for (const phrase of phrases) {
        const normalized = normText(phrase)
        lookup.push({
          part,
          factor: Number(factor),
          phrase: normalized,
          phraseNoPrefix: normalized.split(' ').slice(1).join(' ')
        })
      }
    }
  }
  return lookup
})()

// "Estou satisfeito com o ajuste do carro" → tudo 0 (nenhuma frase de peça casa)
// Até 5 comentários por volta; cada frase aponta uma peça diferente.
// "Estou satisfeito..." não casa com nenhuma peça → tudo 0 (OK).
function parseLapComments(comments?: string[]): Record<PartKey, number> {
  const base: Record<PartKey, number> = { wng: 0, eng: 0, bra: 0, gea: 0, sus: 0 }
  if (!comments || !comments.length) return base
  for (const c of comments) {
    const text = normText(c)
    for (const entry of COMMENT_LOOKUP) {
      if (text.includes(entry.phrase) || text.includes(entry.phraseNoPrefix)) {
        base[entry.part] = entry.factor
      }
    }
  }
  return base
}

// ===== Port de PracticeHelper.PartSetup (com suporte a diretor técnico) =====
// Sem DT (proCalc=false): comportamento antigo — a zona de satisfação é `sz`
// (ZS do piloto). Com DT (proCalc=true): a faixa "satisfeito" (sat=0) tem
// largura `szDT` (= ZS do piloto + ZS do DT por peça) e as faixas laterais
// ±1/±2/±3 usam `sz` como unidade de deslocamento. Port fiel de
// PracticeHelper.PartSetup (addHint + construtor).
class PartSetup {
  ia: [number, number] = [0, 999]
  hints = new Map<number, number>()
  offset = 0
  hsz: number
  constructor(
    private proCalc: boolean,
    public sz: number,
    private szDT: number
  ) {
    this.hsz = (proCalc ? szDT - 1 : sz - 1) * 0.5
  }
  addHint(point: number, sat: number) {
    this.hints.set(Math.round(point), sat)
    if (!this.proCalc) {
      const lk = sat - 0.5
      const lb =
        sat === -3 ? 0 : lk < 0
          ? Math.ceil(point + lk * this.sz + 0.5)
          : Math.floor(point + lk * this.sz + 0.5)
      const uk = sat + 0.5
      const ub =
        sat === 3 ? 999 : uk < 0
          ? Math.ceil(point + uk * this.sz - 0.5)
          : Math.floor(point + uk * this.sz - 0.5)
      this.ia = [Math.max(this.ia[0], lb), Math.min(this.ia[1], ub)]
      return
    }
    const half = 0.5 * this.szDT
    let lb: number
    let ub: number
    switch (sat) {
      case -3:
        lb = 0
        ub = Math.ceil(point - half - 3 * this.sz - 0.5)
        break
      case -2:
        lb = Math.ceil(point - half - 3 * this.sz + 0.5)
        ub = Math.ceil(point - half - this.sz - 0.5)
        break
      case -1:
        lb = Math.ceil(point - half - this.sz + 0.5)
        ub = Math.ceil(point - half - 0.5)
        break
      case 0:
        lb = Math.ceil(point - half + 0.5)
        ub = Math.floor(point + half - 0.5)
        break
      case 1:
        lb = Math.floor(point + half + 0.5)
        ub = Math.floor(point + half + this.sz - 0.5)
        break
      case 2:
        lb = Math.floor(point + half + this.sz + 0.5)
        ub = Math.floor(point + half + 3 * this.sz - 0.5)
        break
      case 3:
        lb = Math.floor(point + half + 3 * this.sz + 0.5)
        ub = 999
        break
      default:
        return
    }
    this.ia = [Math.max(this.ia[0], lb), Math.min(this.ia[1], ub)]
  }
  get rawIdeal() { return Math.floor((this.ia[0] + this.ia[1]) / 2) }
  get ideal() { return this.rawIdeal + this.offset }
  get error() { return Math.ceil((this.ia[1] - this.ia[0]) / 2) }
  // O treino só desvia do setup da fórmula quando ficou "consistente":
  // intervalo não contraditório (ia[0] <= ia[1]) e estreito o bastante
  // (erro <= ZS / CONSISTENCIA_DIV). Fora disso o setup definitivo fica na fórmula.
  get consistent() {
    if (this.ia[0] > this.ia[1]) return false
    return this.error <= Math.max(1, Math.floor(this.sz / CONSISTENCIA_DIV))
  }
  next() {
    const lia = (this.ia[0] + this.ia[1]) / 2
    const guess = lia > 200 ? lia - this.hsz : lia + this.hsz
    const c = Math.ceil(guess)
    return this.hints.has(c) ? Math.floor(guess) : c
  }
}

function fmtTime(t: number | null) {
  if (t == null || Number.isNaN(t)) return '—'
  const ms = Math.round(t * 1000)
  const m = Math.floor(ms / 60000)
  const s = Math.floor((ms % 60000) / 1000)
  const r = ms % 1000
  return `${m}:${String(s).padStart(2, '0')}.${String(r).padStart(3, '0')}`
}

function clampWings(front: number, rear: number, ws: number): [number, number] {
  let f = front + ws
  let r = rear - ws
  if (f < 0) { r += f; f = 0 }
  else if (r > 999) { f += r - 999; r = 999 }
  else if (r < 0) { f += r; r = 0 }
  else if (f > 999) { r += f - 999; f = 999 }
  return [f, r]
}

// ===== Volta sugerida p/ ajuste de asas (port de getWingSplitPracticeLap) =====
function wingSplitPracticeLap(
  laps: PracticeLap[],
  trackSplit: number,
  bestSplit: number,
  initial: { asas: number; motor: number; freios: number; cambio: number; suspensao: number }
): { wngF: number; wngR: number; eng: number; bra: number; gea: number; sus: number } {
  // maior grupo com mesmo setup não-asa (empate → melhor tempo líquido)
  const groups = new Map<string, PracticeLap[]>()
  for (const l of laps) {
    const k = `${l.engine}|${l.brakes}|${l.gear}|${l.susp}|${l.tyreName}`
    groups.set(k, [...(groups.get(k) ?? []), l])
  }
  let best: PracticeLap[] | null = null
  for (const g of groups.values()) {
    if (
      !best ||
      g.length > best.length ||
      (g.length === best.length && g[0].netTime < best[0].netTime)
    ) {
      best = g
    }
  }

  const ref0 = trackSplit !== 0 ? trackSplit : 70

  // sem voltas: setup da fórmula com o split da pista
  if (!best || best.length === 0) {
    const wings = clampWings(initial.asas, initial.asas, trackSplit)
    return {
      wngF: wings[0],
      wngR: wings[1],
      eng: initial.motor,
      bra: initial.freios,
      gea: initial.cambio,
      sus: initial.suspensao
    }
  }

  const build = (ref: number) => {
    let base = best![0]
    let wings: [number, number]
    if (best!.length === 1) {
      wings = clampWings(base.fw, base.rw, ref)
    } else if (best!.length === 2) {
      wings = clampWings(base.fw, base.rw, ref * 2)
      if (best![1].fw === wings[0] && best![1].rw === wings[1]) {
        base = best![1]
        wings = clampWings(base.fw, base.rw, ref * 2)
      }
    } else {
      // 3+ voltas no grupo: usa a Sugerida (bestWingSplit)
      wings = clampWings(base.fw, base.rw, bestSplit)
    }
    return {
      wngF: wings[0],
      wngR: wings[1],
      eng: base.engine,
      bra: base.brakes,
      gea: base.gear,
      sus: base.susp
    }
  }

  // se o setup sugerido já foi usado, inverte/amplia o split (ref × −1.5) e tenta de novo
  let ref = ref0
  let settings = build(ref)
  for (let count = 0; count < 5; count++) {
    const used = laps.some(
      l =>
        l.fw === settings.wngF && l.rw === settings.wngR &&
        l.engine === settings.eng && l.brakes === settings.bra &&
        l.gear === settings.gea && l.susp === settings.sus
    )
    if (!used) return settings
    ref = Math.trunc(ref * -1.5)
    settings = build(ref)
  }
  return settings
}

export function TreinosPlanner({
  car, driver, td, tdName, track, laps, q1ActualSetup,
  q1Temp, q1Weather, q2Temp, q2Weather, raceTemp, raceWeather
}: {
  car: CarFormula
  driver: DriverFormula
  td?: TDFormula | null
  tdName?: string | null
  track: TrackFormula
  laps: PracticeLap[]
  q1ActualSetup?: Q1ActualSetup | null
  q1Temp: number
  q1Weather: Weather
  q2Temp: number
  q2Weather: Weather
  raceTemp: number
  raceWeather: Weather
}) {
  const dsz = Math.round(calculateZS(driver)) // ZS do piloto
  const hasTd = td != null
  const tdSZ = useMemo(() => (td ? calculateTDAllSZ(td) : null), [td])

     const [mode, setMode] = useState<'ideal' | 'refinar' | 'inicial' | 'asas'>('ideal')
  const practiceDone = laps.length >= 8
  // Com as 8 voltas feitas não há mais o que refinar: o modo vira "ideal"
  // (setup definitivo) e a opção "refinar" fica desabilitada.
  const modeEff = practiceDone && mode === 'refinar' ? 'ideal' : mode

  const calc = useMemo(() => {
    // sz efetivo por peça = ZS do piloto (+ ajuste do DT, quando houver).
    const mk = (part: PartKey): PartSetup => {
      const eff = hasTd && tdSZ ? dsz + tdSZ[part] : dsz
      return new PartSetup(hasTd, dsz, eff)
    }
    const ps = {
      wng: mk('wng'),
      eng: mk('eng'),
      bra: mk('bra'),
      gea: mk('gea'),
      sus: mk('sus')
    } as Record<PartKey, PartSetup>

    // Comentários de cada volta viram satisfação por peça (parseLapComments);
    // "Estou satisfeito com o ajuste do carro" não casa com nenhuma peça → tudo 0.
    for (const l of laps) {
           const f = parseLapComments(l.comments)
      ps.wng.addHint((l.fw + l.rw) / 2, f.wng)
      ps.eng.addHint(l.engine, f.eng)
      ps.bra.addHint(l.brakes, f.bra)
      ps.gea.addHint(l.gear, f.gea)
      ps.sus.addHint(l.susp, f.sus)
    }

    // ===== Split de asas (port de calculateWingSplit) =====
    const baseSplit = track.setup_split || 70
    const groups = new Map<string, PracticeLap[]>()
    for (const l of laps) {
      const k = `${l.engine}|${l.brakes}|${l.gear}|${l.susp}|${l.tyreName}`
      groups.set(k, [...(groups.get(k) ?? []), l])
    }
    let bestGroup: PracticeLap[] = []
    for (const g of groups.values()) if (g.length > bestGroup.length) bestGroup = g

    const bySplit = new Map<number, number>()
    for (const l of bestGroup) {
      bySplit.set(Math.floor((l.fw - l.rw) / 2), Math.round(l.netTime * 1000))
    }
    const pts = [...bySplit.entries()].map(([s, t]) => ({ s, t }))

    let suggested = pts.length
      ? pts.reduce((a, b) => (b.t < a.t ? b : a)).s
      : 0
    if (pts.length >= 3) {
      const toAttempt = (p: { s: number; t: number }) => ({
        frontWing: p.s * 2,
        rearWing: 0,
        minutes: Math.floor(p.t / 60000),
        seconds: Math.floor((p.t % 60000) / 1000),
        milliseconds: p.t % 1000
      })
      const v = calculateWingAdjustment({
        attempt1: toAttempt(pts[0]),
        attempt2: toAttempt(pts[1]),
        attempt3: toAttempt(pts[2])
      })
      if (Number.isFinite(v) && Math.abs(v) < Math.abs(2.5 * baseSplit)) {
        suggested = Math.round(v)
      }
    }

    // adjustWingSplit: desloca o ideal das asas pelo split sugerido
    const rawW = ps.wng.rawIdeal
    const [wingFront, wingRear] = clampWings(rawW, rawW, suggested)
    ps.wng.offset = wingFront - rawW

    // médias (linha M. da ferramenta)
    const n = laps.length || 1
    const avg = {
      tempo: laps.reduce((a, l) => a + l.lapTime, 0) / n,
      erro: laps.reduce((a, l) => a + l.driverError, 0) / n,
      liquido: laps.reduce((a, l) => a + l.netTime, 0) / n
    }

    return { ps, baseSplit, suggested, wingFront, wingRear, avg }
  }, [laps, dsz, tdSZ, hasTd, track])

    // Divisão de asas: default = sugerida pelos treinos (editável)
  const [wingStr, setWingStr] = useState(() => String(calc.suggested))
    // % de chuva no setup misto da corrida (seco = 100 − wetPct, soma sempre 100%)
  const [wetPct, setWetPct] = useState(() => (raceWeather === 'chuva' ? 100 : 0))
  const wing = useMemo(() => {
    const n = parseInt(wingStr, 10)
    return Number.isNaN(n) ? 0 : Math.min(499, Math.max(-499, n))
  }, [wingStr])

  const mkSetup = (temperature: number, weather: Weather) => {
    const p = { track, temperature, weather, driver, car }
    return {
      asas: calculateWings(p),
      motor: calculateEngine(p),
      freios: calculateBrakes(p),
      cambio: calculateGearbox(p),
      suspensao: calculateSuspension(p)
    }
  }

     const q1Setup = mkSetup(q1Temp, q1Weather)
   const q2Setup = mkSetup(q2Temp, q2Weather)

  // ===== Setup Corrida misto (seco/chuva) =====
  const drySetup = mkSetup(raceTemp, 'seco')
  const wetSetup = mkSetup(raceTemp, 'chuva')
  const blend = (a: number, b: number) =>
    Math.round((a * (100 - wetPct) + b * wetPct) / 100)
  const raceSetup = {
    asas: blend(drySetup.asas, wetSetup.asas),
    motor: blend(drySetup.motor, wetSetup.motor),
    freios: blend(drySetup.freios, wetSetup.freios),
    cambio: blend(drySetup.cambio, wetSetup.cambio),
    suspensao: blend(drySetup.suspensao, wetSetup.suspensao)
  }

    // ===== Antes × Depois do refino =====
  const [showRefined, setShowRefined] = useState(true)
  const hasLaps = laps.length > 0
  const hasQ1Actual = q1ActualSetup != null
  const applyRef = showRefined && (hasLaps || hasQ1Actual)
  // Âncora do deslocamento aplicado a Q2/corrida:
  //  1) Q1 real (setup usado na volta do Q1, vindo do GPRO) — tem prioridade;
  //  2) senão, o treino refinado, mas SÓ quando o intervalo é "consistente"
  //     (PartSetup.consistent). Intervalo largo/contraditório → off 0 → fórmula.
  const q1Anchor = applyRef ? q1ActualSetup : null
  const practiceRef = (consistent: boolean) => applyRef && !q1Anchor && consistent
  const off = {
    asas: q1Anchor
      ? Math.round((q1Anchor.fw + q1Anchor.rw) / 2) - q1Setup.asas
      : practiceRef(calc.ps.wng.consistent)
        ? calc.ps.wng.rawIdeal - q1Setup.asas
        : 0,
    motor: q1Anchor
      ? q1Anchor.engine - q1Setup.motor
      : practiceRef(calc.ps.eng.consistent)
        ? calc.ps.eng.ideal - q1Setup.motor
        : 0,
    freios: q1Anchor
      ? q1Anchor.brakes - q1Setup.freios
      : practiceRef(calc.ps.bra.consistent)
        ? calc.ps.bra.ideal - q1Setup.freios
        : 0,
    cambio: q1Anchor
      ? q1Anchor.gear - q1Setup.cambio
      : practiceRef(calc.ps.gea.consistent)
        ? calc.ps.gea.ideal - q1Setup.cambio
        : 0,
    suspensao: q1Anchor
      ? q1Anchor.susp - q1Setup.suspensao
      : practiceRef(calc.ps.sus.consistent)
        ? calc.ps.sus.ideal - q1Setup.suspensao
        : 0
  }
  const applyOff = (s: { asas: number; motor: number; freios: number; cambio: number; suspensao: number }) => ({
    asas: s.asas + off.asas,
    motor: s.motor + off.motor,
    freios: s.freios + off.freios,
    cambio: s.cambio + off.cambio,
    suspensao: s.suspensao + off.suspensao
  })
    const q1F = applyOff(q1Setup)
  const q2F = applyOff(q2Setup)
  const dryF = applyOff(drySetup)
  const wetF = applyOff(wetSetup)
  const raceF = applyOff(raceSetup)

  // ===== Valores "Use:" por modo =====
  const use = (() => {
    const { ps, wingFront, wingRear } = calc
    if (modeEff === 'inicial') {
      return { wngF: 500, wngR: 500, eng: 500, bra: 500, gea: 500, sus: 500 }
    }
       if (modeEff === 'refinar') {
      // refina com asas IGUAIS (sem split) — isola o feedback das demais peças
      const nextW = ps.wng.next()
      return {
        wngF: nextW, wngR: nextW,
        eng: ps.eng.next(), bra: ps.bra.next(), gea: ps.gea.next(), sus: ps.sus.next()
      }
    }
     if (modeEff === 'asas') {
      return wingSplitPracticeLap(
        laps,
        track.setup_split || 70,
        calc.suggested,
        mkSetup(raceTemp, raceWeather)
      )
    }
       // ideal: "antes do refino" ou sem voltas → fórmula pura (Q1); "depois" → refinado
    if (laps.length === 0 || !showRefined) {
      return {
        wngF: q1Setup.asas + wing,
        wngR: q1Setup.asas - wing,
        eng: q1Setup.motor,
        bra: q1Setup.freios,
        gea: q1Setup.cambio,
        sus: q1Setup.suspensao
      }
    }
    // com voltas: peça com treino "consistente" usa o refinado; as demais
    // ficam na fórmula Q1 (intervalo largo/contraditório não desvia da fórmula)
    return {
      wngF: ps.wng.consistent ? wingFront : q1Setup.asas + wing,
      wngR: ps.wng.consistent ? wingRear : q1Setup.asas - wing,
      eng: ps.eng.consistent ? ps.eng.ideal : q1Setup.motor,
      bra: ps.bra.consistent ? ps.bra.ideal : q1Setup.freios,
      gea: ps.gea.consistent ? ps.gea.ideal : q1Setup.cambio,
      sus: ps.sus.consistent ? ps.sus.ideal : q1Setup.suspensao
    }
  })()
  // "Ajuste Ideal" = setup definitivo: treino consistente → valor refinado
  // (com ±erro); treino inconsistente (intervalo largo/contraditório) → fórmula
  // da sessão (Q1), sem ±erro. Assim o ideal nunca contradiz o setup OK.
  const definitive = (ps: PartSetup, refined: number, formula: number) =>
    ps.consistent ? { value: refined, err: ps.error } : { value: formula, err: null }
  const dWng = definitive(calc.ps.wng, calc.wingFront, q1Setup.asas + wing)
  const dWngR = definitive(calc.ps.wng, calc.wingRear, q1Setup.asas - wing)
  const dEng = definitive(calc.ps.eng, calc.ps.eng.ideal, q1Setup.motor)
  const dBra = definitive(calc.ps.bra, calc.ps.bra.ideal, q1Setup.freios)
  const dGea = definitive(calc.ps.gea, calc.ps.gea.ideal, q1Setup.cambio)
  const dSus = definitive(calc.ps.sus, calc.ps.sus.ideal, q1Setup.suspensao)

  const rows: { label: string; part: PartKey; ideal: number; err: number | null; use: number }[] = [
    { label: 'Asa Dianteira', part: 'wng', ideal: dWng.value, err: dWng.err, use: use.wngF },
    { label: 'Asa Traseira', part: 'wng', ideal: dWngR.value, err: dWngR.err, use: use.wngR },
    { label: 'Motor', part: 'eng', ideal: dEng.value, err: dEng.err, use: use.eng },
    { label: 'Freio', part: 'bra', ideal: dBra.value, err: dBra.err, use: use.bra },
    { label: 'Câmbio', part: 'gea', ideal: dGea.value, err: dGea.err, use: use.gea },
    { label: 'Suspensão', part: 'sus', ideal: dSus.value, err: dSus.err, use: use.sus }
  ]

  return (
    <div className="space-y-6">
      {/* ===== Voltas de treino ===== */}
      <Card>
        <CardHeader className="p-4 pb-2">
          <CardTitle className="text-base">
            Voltas de treino ({laps.length}/8) — {track.name}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 p-4 pt-0">
          <div className="overflow-x-auto rounded-md border">
            <table className="w-full text-xs sm:text-sm">
              <thead>
                <tr className="border-b bg-muted/50">
                  <th className="px-2 py-1">#</th>
                  <th className="px-2 py-1">Tempo</th>
                  <th className="px-2 py-1">Erro</th>
                  <th className="px-2 py-1">Líquido</th>
                  <th className="px-2 py-1">AsD</th>
                  <th className="px-2 py-1">AsT</th>
                  <th className="px-2 py-1">Mot</th>
                  <th className="px-2 py-1">Fre</th>
                  <th className="px-2 py-1">Câm</th>
                  <th className="px-2 py-1">Sus</th>
                 <th className="px-2 py-1 text-center">Pneus</th>
                  <th className="px-2 py-1">Feedback</th>
                </tr>
              </thead>
                           <tbody>
                {laps.length === 0 && (
                  <tr>
                    <td colSpan={12} className="px-2 py-4 text-center text-muted-foreground">
                      Nenhuma volta de treino completada — use o modo &quot;volta inicial&quot;
                      (tudo 500) para começar os treinos no GPRO.
                    </td>
                  </tr>
                )}
                {laps.map(l => (
                  <tr key={l.volta} className="border-b last:border-0">
                    <td className="px-2 py-1 text-center font-semibold">{l.volta}</td>
                    <td className="px-2 py-1 text-center">{fmtTime(l.lapTime)}</td>
                    <td className="px-2 py-1 text-center">{fmtTime(l.driverError)}</td>
                    <td className="px-2 py-1 text-center font-semibold">{fmtTime(l.netTime)}</td>
                    <td className="px-2 py-1 text-center">{l.fw}</td>
                    <td className="px-2 py-1 text-center">{l.rw}</td>
                    <td className="px-2 py-1 text-center">{l.engine}</td>
                    <td className="px-2 py-1 text-center">{l.brakes}</td>
                    <td className="px-2 py-1 text-center">{l.gear}</td>
                    <td className="px-2 py-1 text-center">{l.susp}</td>
                    <td className="px-2 py-1 text-center">{l.tyreName}</td>
                    <td className="px-2 py-1 text-center text-xs text-muted-foreground">
                      {(() => {
                        const f = parseLapComments(l.comments)
                        const parts: string[] = []
                        if (f.wng) parts.push(`Asas ${f.wng > 0 ? '+' : ''}${f.wng}`)
                        if (f.eng) parts.push(`Motor ${f.eng > 0 ? '+' : ''}${f.eng}`)
                        if (f.bra) parts.push(`Freios ${f.bra > 0 ? '+' : ''}${f.bra}`)
                        if (f.gea) parts.push(`Câmbio ${f.gea > 0 ? '+' : ''}${f.gea}`)
                        if (f.sus) parts.push(`Susp ${f.sus > 0 ? '+' : ''}${f.sus}`)
                        return parts.length ? parts.join(', ') : 'OK'
                      })()}
                    </td>
                  </tr>
                ))}
                {laps.length > 0 && (
                  <tr className="bg-muted/30">
                    <td className="px-2 py-1 text-center font-semibold">M.</td>
                    <td className="px-2 py-1 text-center">{fmtTime(calc.avg.tempo)}</td>
                    <td className="px-2 py-1 text-center">{fmtTime(calc.avg.erro)}</td>
                    <td className="px-2 py-1 text-center">{fmtTime(calc.avg.liquido)}</td>
                    <td colSpan={8} />
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center gap-6 text-sm">
            <span>
              Dif. de asas base: <strong>{calc.baseSplit}</strong>
            </span>
            <span>
              Sugerida: <strong>{calc.suggested}</strong>
            </span>
            <span className="text-xs text-muted-foreground">
              ZS piloto: {dsz} • DT: {hasTd ? (tdName || 'contratado') : '—'}
            </span>
          </div>         
        </CardContent>
      </Card>

      {/* ===== Ajuste ideal + Use ===== */}
      <Card>
        <CardHeader className="p-4 pb-2">
          <CardTitle className="text-base">O que deseja fazer?</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 p-4 pt-0">
          <select
            className="h-8 w-72 rounded-md border border-input bg-background px-2 text-sm"
            value={modeEff}
            onChange={e => setMode(e.target.value as 'ideal' | 'refinar' | 'inicial' | 'asas')}
          >
            <option value="ideal">Desejo usar o ajuste ideal</option>
            <option value="refinar" disabled={practiceDone}>
              Desejo refinar o ajuste{practiceDone ? ' (treino concluído)' : ''}
            </option>
            <option value="inicial">Desejo calcular valores para a volta inicial</option>
            <option value="asas">Desejo fazer uma volta de ajuste de asas</option>
          </select>

          <div className="overflow-x-auto rounded-md border">
            <table className="w-full text-xs sm:text-sm">
              <thead>
                <tr className="border-b bg-muted/50">
                  <th className="px-2 py-1" rowSpan={2}>Peça</th>
                  <th className="px-2 py-1" colSpan={2}>ZS</th>
                  <th className="px-2 py-1" colSpan={2}>Ajuste Ideal</th>
                  <th className="px-2 py-1" rowSpan={2}>Use:</th>
                </tr>
                <tr className="border-b bg-muted/50">
                  <th className="px-2 py-1">Piloto</th>
                  <th className="px-2 py-1">DT</th>
                  <th className="px-2 py-1">Ajuste</th>
                  <th className="px-2 py-1">±Erro</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(r => (
                  <tr key={r.label} className="border-b last:border-0">
                    <td className="px-2 py-1 font-medium">{r.label}</td>
                    <td className="px-2 py-1 text-center">{dsz}</td>
                    <td className="px-2 py-1 text-center">
                      {hasTd && tdSZ ? tdSZ[r.part] : 0}
                    </td>
                    <td className="px-2 py-1 text-center font-semibold">
                      {r.ideal}
                    </td>
                    <td
                      className="px-2 py-1 text-center text-red-600"
                      title={r.err == null ? 'Treino inconsistente: usando a fórmula da sessão' : undefined}
                    >
                      {r.err == null ? '—' : `±${r.err}`}
                    </td>
                    <td className="px-2 py-1 text-center font-semibold text-blue-700">
                      {r.use}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <p className="text-xs text-muted-foreground">
            &quot;Use&quot; são os valores para a próxima volta de treino no GPRO: no modo{' '}
            <strong>ideal</strong>, o meio do intervalo; em <strong>refinar</strong>, o
            ponto de sondagem (o ±Erro cai pela metade a cada volta); em{' '}
            <strong>volta inicial</strong>, tudo 500 para começar do zero. Quando o treino
            não fecha um intervalo consistente (erro alto ou contraditório), o ajuste ideal
            usa a fórmula calibrada da sessão — indicado por &quot;—&quot; em ±Erro.
          </p>
        </CardContent>
      </Card>
            {/* ===== Divisão de asas + Setups Q2 / Corrida ===== */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-1">
            <span className="text-sm font-medium">Divisão de Asas</span>
            <Input
              type="number"
              min={-499}
              max={499}
              className="h-8 w-24"
              value={wingStr}
              onChange={e => setWingStr(e.target.value)}
              onBlur={() => wingStr === '' && setWingStr(String(calc.suggested))}
            />
          </div>
                 <div className="space-y-1">
            <span className="text-sm font-medium">Setup exibido</span>
            <select
              className="h-8 rounded-md border border-input bg-background px-2 text-sm"
              value={applyRef ? 'depois' : 'antes'}
              onChange={e => setShowRefined(e.target.value === 'depois')}
              disabled={!hasLaps && !hasQ1Actual}
            >
              <option value="antes">Antes do ajuste (fórmula)</option>
              <option value="depois">Depois do ajuste (treino/Q1)</option>
            </select>
          </div>
          <p className="text-xs text-muted-foreground">
            Default = sugerida pelos treinos ({calc.suggested}). &quot;Depois&quot; aplica o
            deslocamento sobre o setup de cada sessão: setup real do Q1 − fórmula Q1
            (quando o Q1 já foi feito); senão, refinado dos treinos − fórmula Q1
            (somente se o treino estiver consistente).
          </p>
          
        </div>

                      <div className="grid gap-6 lg:grid-cols-3">
        {/* ===== Setup Q1 ===== */}
        <Card>
          <CardHeader className="p-4 pb-2">
            <CardTitle className="text-base">Setup Q1</CardTitle>
          </CardHeader>
          <CardContent className="p-4 pt-0">
            <table className="w-full text-xs sm:text-sm">
              <thead>
                <tr className="border-b bg-muted/50">
                  <th className="px-2 py-1 text-center">Temp.</th>
                  <th className="px-2 py-1 text-center">Clima</th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-b">
                  <td className="px-2 py-1 text-center">{q1Temp}°C</td>
                  <td className="px-2 py-1 text-center">{q1Weather}</td>
                </tr>
                <tr className="border-b bg-muted/50">
                  <th className="px-2 py-1 text-center">Peça</th>
                  <th className="px-2 py-1 text-center">Ajuste</th>
                </tr>
                <tr className="border-b"><td className="px-2 py-1 text-center">Asa Diant.</td><td className="px-2 py-1 text-center">{q1Anchor ? q1Anchor.fw : q1F.asas + wing}</td></tr>
                <tr className="border-b"><td className="px-2 py-1 text-center">Asa Tras.</td><td className="px-2 py-1 text-center">{q1Anchor ? q1Anchor.rw : q1F.asas - wing}</td></tr>
                <tr className="border-b"><td className="px-2 py-1 text-center">Motor</td><td className="px-2 py-1 text-center">{q1F.motor}</td></tr>
                <tr className="border-b"><td className="px-2 py-1 text-center">Freios</td><td className="px-2 py-1 text-center">{q1F.freios}</td></tr>
                <tr className="border-b"><td className="px-2 py-1 text-center">Câmbio</td><td className="px-2 py-1 text-center">{q1F.cambio}</td></tr>
                <tr><td className="px-2 py-1 text-center">Suspensão</td><td className="px-2 py-1 text-center">{q1F.suspensao}</td></tr>
              </tbody>
            </table>
          </CardContent>
        </Card>

        {/* ===== Setup Q2 (clima definido) ===== */}
        <Card>
          <CardHeader className="p-4 pb-2">
            <CardTitle className="text-base">Setup Q2</CardTitle>
          </CardHeader>
          <CardContent className="p-4 pt-0">
            <table className="w-full text-xs sm:text-sm">
              <thead>
                <tr className="border-b bg-muted/50">
                  <th className="px-2 py-1 text-center">Temp.</th>
                  <th className="px-2 py-1 text-center">Clima</th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-b">
                  <td className="px-2 py-1 text-center">{q2Temp}°C</td>
                  <td className="px-2 py-1 text-center">{q2Weather}</td>
                </tr>
                <tr className="border-b bg-muted/50">
                  <th className="px-2 py-1 text-center">Peça</th>
                  <th className="px-2 py-1 text-center">Ajuste</th>
                </tr>
                <tr className="border-b"><td className="px-2 py-1 text-center">Asa Diant.</td><td className="px-2 py-1 text-center">{q2F.asas + wing}</td></tr>
                <tr className="border-b"><td className="px-2 py-1 text-center">Asa Tras.</td><td className="px-2 py-1 text-center">{q2F.asas - wing}</td></tr>
                <tr className="border-b"><td className="px-2 py-1 text-center">Motor</td><td className="px-2 py-1 text-center">{q2F.motor}</td></tr>
                <tr className="border-b"><td className="px-2 py-1 text-center">Freios</td><td className="px-2 py-1 text-center">{q2F.freios}</td></tr>
                <tr className="border-b"><td className="px-2 py-1 text-center">Câmbio</td><td className="px-2 py-1 text-center">{q2F.cambio}</td></tr>
                <tr><td className="px-2 py-1 text-center">Suspensão</td><td className="px-2 py-1 text-center">{q2F.suspensao}</td></tr>
              </tbody>
            </table>
          </CardContent>
        </Card>

        {/* ===== Setup Corrida MISTO (seco/chuva) ===== */}
        <Card>
          <CardHeader className="p-4 pb-2">
            <CardTitle className="text-base">Setup Corrida (misto seco/chuva)</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 p-4 pt-0">
            <div className="flex items-center gap-3 text-xs sm:text-sm">
              <span className="w-24 whitespace-nowrap">Seco {100 - wetPct}%</span>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={wetPct}
                onChange={e => setWetPct(Number(e.target.value))}
                className="w-full accent-blue-600"
              />
              <span className="w-24 whitespace-nowrap text-right">Chuva {wetPct}%</span>
            </div>

            <table className="w-full text-xs sm:text-sm">
                           <thead>
                <tr className="border-b bg-muted/50">
                  <th className="px-2 py-1">Peça</th>
                  <th className="px-2 py-1 text-center">Seco</th>
                  <th className="px-2 py-1 text-center">Misto</th>
                  <th className="px-2 py-1 text-center">Chuva</th>
                </tr>
              </thead>
                          <tbody>
                <tr className="border-b">
                  <td className="px-2 py-1">Temperatura</td>
                  <td className="px-2 py-1 text-center">{raceTemp}°C</td>
                  <td className="px-2 py-1 text-center font-semibold">{raceTemp}°C</td>
                  <td className="px-2 py-1 text-center">{raceTemp}°C</td>
                </tr>
                <tr className="border-b">
                  <td className="px-2 py-1">Asa Diant.</td>
                  <td className="px-2 py-1 text-center">{dryF.asas + wing}</td>
                  <td className="px-2 py-1 text-center font-semibold">{raceF.asas + wing}</td>
                  <td className="px-2 py-1 text-center">{wetF.asas + wing}</td>
                </tr>
                <tr className="border-b">
                  <td className="px-2 py-1">Asa Tras.</td>
                  <td className="px-2 py-1 text-center">{dryF.asas - wing}</td>
                  <td className="px-2 py-1 text-center font-semibold">{raceF.asas - wing}</td>
                  <td className="px-2 py-1 text-center">{wetF.asas - wing}</td>
                </tr>
                <tr className="border-b">
                  <td className="px-2 py-1">Motor</td>
                  <td className="px-2 py-1 text-center">{dryF.motor}</td>
                  <td className="px-2 py-1 text-center font-semibold">{raceF.motor}</td>
                  <td className="px-2 py-1 text-center">{wetF.motor}</td>
                </tr>
                <tr className="border-b">
                  <td className="px-2 py-1">Freios</td>
                  <td className="px-2 py-1 text-center">{dryF.freios}</td>
                  <td className="px-2 py-1 text-center font-semibold">{raceF.freios}</td>
                  <td className="px-2 py-1 text-center">{wetF.freios}</td>
                </tr>
                <tr className="border-b">
                  <td className="px-2 py-1">Câmbio</td>
                  <td className="px-2 py-1 text-center">{dryF.cambio}</td>
                  <td className="px-2 py-1 text-center font-semibold">{raceF.cambio}</td>
                  <td className="px-2 py-1 text-center">{wetF.cambio}</td>
                </tr>
                <tr>
                  <td className="px-2 py-1">Suspensão</td>
                  <td className="px-2 py-1 text-center">{dryF.suspensao}</td>
                  <td className="px-2 py-1 text-center font-semibold">{raceF.suspensao}</td>
                  <td className="px-2 py-1 text-center">{wetF.suspensao}</td>
                </tr>
              </tbody>
            </table>
          </CardContent>
        </Card>
      </div>
      <p className="text-xs text-muted-foreground">
        {q1Anchor
          ? 'Setups Q2/Corrida = setup real do Q1 + diferença da fórmula (sessão − Q1). Asas usam a Divisão de Asas acima.'
          : hasLaps
            ? 'Setups Q2/Corrida = fórmula da sessão + ajuste do treino consistente (refinado − fórmula Q1). Asas usam a Divisão de Asas acima.'
            : 'Sem voltas de treino ainda — setups Q2/Corrida são apenas a fórmula de cada sessão.'}
      </p>
      </div>
    </div>
  )
}