// Rebalanceamento de carteira: calcula quanto comprar ou vender de cada ativo
// para voltar às metas de alocação, com ou sem aporte, respeitando o caixa.
// Ferramenta educacional de planejamento; não recomenda compra ou venda.

import { z } from 'zod'
import { parseBrNumber } from './br-number.ts'

const MAX_POSITIONS = 100
const TICKER_RE = /^[A-Z0-9]{2,12}$/

export const rebalanceRequestSchema = z
  .object({
    positions: z
      .array(
        z.object({
          ticker: z.string().trim().min(1).max(12),
          qty: z.number().finite().min(0).max(1e12),
          price: z.number().finite().positive().max(1e7),
          targetWeight: z.number().finite().min(0).max(100),
        })
      )
      .min(1)
      .max(MAX_POSITIONS),
    contribution: z.number().finite().min(0).max(1e12).default(0),
    bandPct: z.number().finite().min(0).max(20).default(0),
    allowSells: z.boolean().default(true),
  })
  .superRefine((value, ctx) => {
    const sum = value.positions.reduce((acc, p) => acc + p.targetWeight, 0)
    if (Math.abs(sum - 100) > 0.05) {
      ctx.addIssue({
        code: 'custom',
        path: ['positions'],
        message: `As metas devem somar 100% (soma atual: ${sum.toFixed(2).replace('.', ',')}%).`,
      })
    }
    const seen = new Set<string>()
    value.positions.forEach((p, index) => {
      const ticker = p.ticker.toUpperCase()
      if (!TICKER_RE.test(ticker)) {
        ctx.addIssue({ code: 'custom', path: ['positions', index, 'ticker'], message: `Ticker inválido: ${p.ticker}.` })
      }
      if (seen.has(ticker)) {
        ctx.addIssue({ code: 'custom', path: ['positions', index, 'ticker'], message: `Ticker repetido: ${ticker}.` })
      }
      seen.add(ticker)
    })
    if (value.contribution === 0 && value.positions.every(p => p.qty === 0)) {
      ctx.addIssue({ code: 'custom', path: ['positions'], message: 'Informe posições ou um aporte maior que zero.' })
    }
  })

export type RebalanceInput = z.infer<typeof rebalanceRequestSchema>

export interface RebalancePositionInput {
  ticker: string
  qty: number
  price: number
  targetWeight: number
}

export interface ParsedRebalancePositions {
  positions: RebalancePositionInput[]
  errors: string[]
}

export type RebalanceAction = 'buy' | 'sell' | 'hold'

export interface RebalanceRow {
  ticker: string
  qty: number
  price: number
  currentValue: number
  currentWeightPct: number
  targetWeightPct: number
  targetValue: number
  /** Peso atual (sobre o patrimônio já com o aporte) menos a meta, em pontos percentuais. */
  driftPctPoints: number
  action: RebalanceAction
  /** Quantidade líquida: positiva compra, negativa venda. */
  tradeQty: number
  /** Valor líquido: positivo compra, negativo venda. */
  tradeValue: number
  afterQty: number
  afterValue: number
  afterWeightPct: number
}

export interface RebalanceResult {
  totalCurrent: number
  contribution: number
  totalAfter: number
  investedAfter: number
  buysValue: number
  sellsValue: number
  tradedValue: number
  tradedPct: number
  cashLeftover: number
  maxDriftPctPoints: number
  allowSells: boolean
  bandPct: number
  rows: RebalanceRow[]
  warnings: string[]
}

function splitLine(line: string): string[] {
  if (line.includes(';')) return line.split(';')
  if (line.includes('\t')) return line.split('\t')
  return line.split(',')
}

/** Lê linhas `ticker;quantidade;preço;meta%` (também aceita tab, vírgula, cabeçalho e comentários com #). */
export function parseRebalancePositions(text: string): ParsedRebalancePositions {
  const positions: RebalancePositionInput[] = []
  const errors: string[] = []
  const seen = new Set<string>()
  const lines = String(text ?? '').split(/\r?\n/)
  let firstEntry = true

  for (let index = 0; index < lines.length; index++) {
    const rawLine = lines[index]!.trim()
    if (!rawLine || rawLine.startsWith('#')) continue
    const lineNo = index + 1
    const fields = splitLine(rawLine).map(field => field.trim())

    if (firstEntry && /^(ticker|ativo)$/i.test(fields[0] ?? '') && /^(qtd|quantidade|qty)$/i.test(fields[1] ?? '')) {
      firstEntry = false
      continue
    }
    firstEntry = false

    if (fields.length < 4) {
      errors.push(`Linha ${lineNo}: são necessários 4 campos (ticker;quantidade;preço;meta%).`)
      continue
    }
    if (fields.length > 4) {
      errors.push(`Linha ${lineNo}: campos demais (use ; ou tab como separador: ticker;quantidade;preço;meta%).`)
      continue
    }
    if (positions.length >= MAX_POSITIONS) {
      errors.push(`Linha ${lineNo}: limite de ${MAX_POSITIONS} ativos por cálculo.`)
      break
    }

    const [tickerField, qtyField, priceField, weightField] = fields
    const ticker = (tickerField ?? '').toUpperCase()
    const qty = parseBrNumber(qtyField ?? '')
    const price = parseBrNumber(priceField ?? '')
    const targetWeight = parseBrNumber(weightField ?? '')

    const issues: string[] = []
    if (!TICKER_RE.test(ticker)) issues.push('ticker inválido (2 a 12 letras/números)')
    if (qty === null || qty < 0) issues.push('quantidade deve ser zero ou positiva')
    if (price === null || price <= 0) issues.push('preço deve ser um número positivo')
    if (targetWeight === null || targetWeight < 0 || targetWeight > 100) issues.push('meta deve ficar entre 0 e 100 (%)')
    if (issues.length > 0) {
      errors.push(`Linha ${lineNo}: ${issues.join('; ')}.`)
      continue
    }
    if (seen.has(ticker)) {
      errors.push(`Linha ${lineNo}: ticker repetido (${ticker}).`)
      continue
    }
    seen.add(ticker)
    positions.push({ ticker, qty: qty!, price: price!, targetWeight: targetWeight! })
  }

  if (errors.length === 0 && positions.length > 0) {
    const sum = positions.reduce((acc, p) => acc + p.targetWeight, 0)
    if (Math.abs(sum - 100) > 0.05) {
      errors.push(`As metas devem somar 100% (soma atual: ${sum.toFixed(2).replace('.', ',')}%).`)
    }
  }

  return { positions, errors }
}

const floorQty = (value: number): number => Math.max(0, Math.floor(value + 1e-9))

function brl(value: number): string {
  return `R$ ${value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

export function computeRebalance(input: RebalanceInput): RebalanceResult {
  const { contribution, bandPct, allowSells } = input
  const positions = input.positions.map(p => ({ ...p, ticker: p.ticker.trim().toUpperCase() }))
  const totalCurrent = positions.reduce((sum, p) => sum + p.qty * p.price, 0)
  const totalAfter = totalCurrent + contribution

  const meta = positions.map(p => {
    const currentValue = p.qty * p.price
    const targetValue = (totalAfter * p.targetWeight) / 100
    const driftPctPoints = totalAfter > 0 ? (currentValue / totalAfter) * 100 - p.targetWeight : -p.targetWeight
    return { ...p, currentValue, targetValue, driftPctPoints }
  })

  const tradeQty = meta.map(() => 0)
  const skipped: string[] = []
  let scaledBuys = false

  if (allowSells) {
    let sellsProceeds = 0
    const buys: Array<{ index: number; delta: number }> = []

    meta.forEach((m, index) => {
      if (Math.abs(m.driftPctPoints) <= bandPct) return
      const delta = m.targetValue - m.currentValue
      if (delta < -1e-9) {
        const qty = Math.min(m.qty, floorQty(Math.abs(delta) / m.price))
        if (qty === 0) skipped.push(m.ticker)
        tradeQty[index] = -qty
        sellsProceeds += qty * m.price
      } else if (delta > 1e-9) {
        buys.push({ index, delta })
      }
    })

    const wanted = buys.reduce((sum, b) => sum + b.delta, 0)
    const budget = contribution + sellsProceeds
    if (wanted > budget + 1e-9) {
      const ratio = budget / wanted
      if (ratio < 0.98) scaledBuys = true
      for (const buy of buys) buy.delta *= ratio
    }
    for (const buy of buys) {
      const m = meta[buy.index]!
      const qty = floorQty(buy.delta / m.price)
      if (qty === 0) skipped.push(m.ticker)
      tradeQty[buy.index] = qty
    }
  } else if (contribution > 0) {
    const deficits = meta.map(m => Math.max(0, m.targetValue - m.currentValue))
    const sumDeficits = deficits.reduce((sum, d) => sum + d, 0)
    if (sumDeficits > 0) {
      meta.forEach((m, index) => {
        const deficit = deficits[index]!
        if (deficit <= 1e-9) return
        const allocation = (contribution * deficit) / sumDeficits
        const qty = floorQty(allocation / m.price)
        if (qty === 0) skipped.push(m.ticker)
        tradeQty[index] = qty
      })
    }
  }

  const rows: RebalanceRow[] = meta.map((m, index) => {
    const qty = tradeQty[index] ?? 0
    const tradeValue = qty * m.price
    const afterValue = m.currentValue + tradeValue
    return {
      ticker: m.ticker,
      qty: m.qty,
      price: m.price,
      currentValue: m.currentValue,
      currentWeightPct: totalCurrent > 0 ? (m.currentValue / totalCurrent) * 100 : 0,
      targetWeightPct: m.targetWeight,
      targetValue: m.targetValue,
      driftPctPoints: m.driftPctPoints,
      action: qty > 0 ? 'buy' : qty < 0 ? 'sell' : 'hold',
      tradeQty: qty,
      tradeValue,
      afterQty: m.qty + qty,
      afterValue,
      afterWeightPct: totalAfter > 0 ? (afterValue / totalAfter) * 100 : 0,
    }
  })

  const buysValue = rows.reduce((sum, r) => sum + Math.max(0, r.tradeValue), 0)
  const sellsValue = rows.reduce((sum, r) => sum + Math.max(0, -r.tradeValue), 0)
  const tradedValue = buysValue + sellsValue
  const investedAfter = rows.reduce((sum, r) => sum + r.afterValue, 0)
  const cashLeftover = Math.max(0, totalAfter - investedAfter)
  const tradedPct = totalAfter > 0 ? (tradedValue / totalAfter) * 100 : 0
  const maxDriftPctPoints = rows.reduce((max, r) => Math.max(max, Math.abs(r.driftPctPoints)), 0)

  const warnings: string[] = []
  if (sellsValue > 0) {
    warnings.push('Vendas geram custos de corretagem/emolumentos e podem ser tributadas (IR sobre ganho de capital); confira a apuração antes de executar.')
  }
  if (scaledBuys) {
    warnings.push('As compras foram reduzidas proporcionalmente para caber no caixa disponível (arredondamento para ações inteiras).')
  }
  if (skipped.length > 0) {
    warnings.push(`${skipped.join(', ')}: ajuste menor que 1 ação ou insuficiente após o caixa; nada a fazer nesses ativos.`)
  }
  if (cashLeftover > 0.005) {
    warnings.push(`Sobra de caixa de ${brl(cashLeftover)} após o arredondamento para ações inteiras.`)
  }
  if (!allowSells) {
    const overweight = rows.filter(r => r.driftPctPoints > 0.05).map(r => r.ticker)
    if (overweight.length > 0) {
      warnings.push(`Modo aporte: ${overweight.join(', ')} segue acima da meta e não é vendido; o aporte vai para os ativos abaixo da meta.`)
    }
  }
  if (tradedValue === 0) {
    warnings.push('Nenhum ajuste necessário com os parâmetros informados.')
  }

  return {
    totalCurrent,
    contribution,
    totalAfter,
    investedAfter,
    buysValue,
    sellsValue,
    tradedValue,
    tradedPct,
    cashLeftover,
    maxDriftPctPoints,
    allowSells,
    bandPct,
    rows,
    warnings,
  }
}
