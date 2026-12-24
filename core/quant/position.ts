// Dimensionamento de posição (position sizing) com orçamento de risco.
// Regra prática: arriscar uma fração fixa do capital por operação e dimensionar
// a quantidade pelo stop, não pelo "quanto se quer ganhar". Ferramenta educacional.

import { z } from 'zod'

const optionalQueryNumber = (min: number, max: number) =>
  z.preprocess(
    value => (value === '' || value === undefined || value === null ? undefined : value),
    z.coerce.number().finite().min(min).max(max).optional()
  )

export const positionQuerySchema = z
  .object({
    capital: z.coerce.number().finite().min(100).max(1e12),
    riskPct: z.coerce.number().finite().min(0.05).max(10),
    entry: z.coerce.number().finite().positive().max(1e7),
    stop: z.coerce.number().finite().positive().max(1e7),
    maxPositionPct: optionalQueryNumber(1, 100),
    target: optionalQueryNumber(0.01, 1e7),
  })
  .superRefine((value, ctx) => {
    if (value.stop >= value.entry) {
      ctx.addIssue({ code: 'custom', path: ['stop'], message: 'O stop deve ficar abaixo do preço de entrada (posição comprada).' })
    }
    if (value.target !== undefined && value.target <= value.entry) {
      ctx.addIssue({ code: 'custom', path: ['target'], message: 'O alvo deve ficar acima do preço de entrada.' })
    }
  })

export type PositionQuery = z.infer<typeof positionQuerySchema>

export interface PositionParams {
  capital: number
  /** Risco máximo por operação, em pontos percentuais do capital (1 = 1%). */
  riskPct: number
  entry: number
  stop: number
  /** Teto de posição, em pontos percentuais do capital (padrão 20%). */
  maxPositionPct?: number
  target?: number
}

export interface PositionResult {
  capital: number
  riskPct: number
  entry: number
  stop: number
  target: number | null
  maxPositionPct: number
  /** Perda por ação se o stop for executado. */
  riskPerShare: number
  stopDistancePct: number
  /** Orçamento de risco em R$ (capital × risco%). */
  riskBudget: number
  maxPositionValue: number
  qtyByRisk: number
  qtyByCap: number
  /** Quantidade comprada: o menor entre o limite de risco e o teto de posição. */
  qty: number
  limitedBy: 'risk' | 'position-cap'
  positionValue: number
  positionPct: number
  riskAmount: number
  riskPctActual: number
  rewardPerShare: number | null
  rewardRiskRatio: number | null
  potentialProfit: number | null
  /** Taxa de acerto a partir da qual a esperança matemática fica positiva. */
  breakEvenWinRatePct: number | null
  warnings: string[]
}

/** Piso com tolerância para erros de ponto flutuante (nunca compra fração de ação). */
const floorQty = (value: number): number => Math.max(0, Math.floor(value + 1e-9))

function brl(value: number): string {
  return `R$ ${value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

export function computePosition(params: PositionParams): PositionResult {
  const { capital, riskPct, entry, stop } = params
  const maxPositionPct = params.maxPositionPct ?? 20
  const target = params.target ?? null
  const riskPerShare = entry - stop
  const stopDistancePct = (riskPerShare / entry) * 100
  const riskBudget = (capital * riskPct) / 100
  const maxPositionValue = (capital * maxPositionPct) / 100
  const qtyByRisk = floorQty(riskBudget / riskPerShare)
  const qtyByCap = floorQty(maxPositionValue / entry)
  const limitedBy: PositionResult['limitedBy'] = qtyByRisk <= qtyByCap ? 'risk' : 'position-cap'
  const qty = Math.min(qtyByRisk, qtyByCap)
  const positionValue = qty * entry
  const positionPct = (positionValue / capital) * 100
  const riskAmount = qty * riskPerShare
  const riskPctActual = (riskAmount / capital) * 100
  const rewardPerShare = target !== null ? target - entry : null
  const rewardRiskRatio = rewardPerShare !== null ? rewardPerShare / riskPerShare : null
  const potentialProfit = rewardPerShare !== null ? qty * rewardPerShare : null
  const breakEvenWinRatePct =
    rewardPerShare !== null ? (riskPerShare / (riskPerShare + rewardPerShare)) * 100 : null

  const warnings: string[] = []
  if (qty === 0) {
    warnings.push(
      `Nenhuma ação cabe neste orçamento: 1 ação custa ${brl(entry)} e/ou a perda até o stop (${brl(riskPerShare)}/ação) excede o orçamento de risco de ${brl(riskBudget)}.`
    )
  }
  if (riskPct > 5) {
    warnings.push('Risco por operação acima de 5% do capital: poucas perdas seguidas podem comprometer seriamente o patrimônio.')
  }
  if (limitedBy === 'position-cap' && qty > 0) {
    warnings.push(
      `O teto de posição (${maxPositionPct}% do capital) limita a compra antes do stop: o risco efetivo é ${brl(riskAmount)}, abaixo do orçamento de ${brl(riskBudget)}.`
    )
  }
  if (stopDistancePct > 30) {
    warnings.push(`Stop distante (${stopDistancePct.toFixed(1)}% do preço): um ruído comum pode acioná-lo antes da tese se confirmar.`)
  }

  return {
    capital,
    riskPct,
    entry,
    stop,
    target,
    maxPositionPct,
    riskPerShare,
    stopDistancePct,
    riskBudget,
    maxPositionValue,
    qtyByRisk,
    qtyByCap,
    qty,
    limitedBy,
    positionValue,
    positionPct,
    riskAmount,
    riskPctActual,
    rewardPerShare,
    rewardRiskRatio,
    potentialProfit,
    breakEvenWinRatePct,
    warnings,
  }
}
