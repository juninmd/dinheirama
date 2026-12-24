import { describe, expect, test } from 'bun:test'
import { computePosition, positionQuerySchema } from './position.ts'

describe('dimensionamento de posição', () => {
  test('limita a quantidade pelo orçamento de risco e respeita o arredondamento para baixo', () => {
    const r = computePosition({ capital: 50_000, riskPct: 1, entry: 38.5, stop: 35, maxPositionPct: 20 })
    expect(r.riskPerShare).toBeCloseTo(3.5, 10)
    expect(r.riskBudget).toBeCloseTo(500, 10)
    expect(r.maxPositionValue).toBeCloseTo(10_000, 10)
    // 500 / 3,5 = 142,857 -> 142 ações; 10.000 / 38,5 = 259,74 -> 259
    expect(r.qtyByRisk).toBe(142)
    expect(r.qtyByCap).toBe(259)
    expect(r.qty).toBe(142)
    expect(r.limitedBy).toBe('risk')
    expect(r.positionValue).toBeCloseTo(142 * 38.5, 10)
    expect(r.positionPct).toBeCloseTo((142 * 38.5 / 50_000) * 100, 10)
    expect(r.riskAmount).toBeCloseTo(142 * 3.5, 10)
    expect(r.riskPctActual).toBeCloseTo((142 * 3.5 / 50_000) * 100, 10)
    expect(r.riskAmount).toBeLessThanOrEqual(r.riskBudget)
    expect(r.positionValue).toBeLessThanOrEqual(r.maxPositionValue)
    expect(r.warnings).toEqual([])
  })

  test('o teto de posição limita antes do risco e avisa que o orçamento não é usado por inteiro', () => {
    const r = computePosition({ capital: 10_000, riskPct: 2, entry: 20, stop: 18, maxPositionPct: 10 })
    expect(r.qtyByRisk).toBe(100) // 200 / 2
    expect(r.qtyByCap).toBe(50) // 1.000 / 20
    expect(r.qty).toBe(50)
    expect(r.limitedBy).toBe('position-cap')
    expect(r.positionValue).toBe(1_000)
    expect(r.riskAmount).toBe(100)
    expect(r.positionValue).toBeLessThanOrEqual(r.maxPositionValue)
    expect(r.warnings.some(w => w.includes('teto de posição'))).toBe(true)
  })

  test('alvo calcula relação risco/retorno, ganho potencial e taxa de acerto de equilíbrio', () => {
    const r = computePosition({ capital: 50_000, riskPct: 1, entry: 38.5, stop: 35, target: 46 })
    expect(r.rewardPerShare).toBeCloseTo(7.5, 10)
    expect(r.rewardRiskRatio).toBeCloseTo(7.5 / 3.5, 10)
    expect(r.potentialProfit).toBeCloseTo(142 * 7.5, 10)
    // 3,5 / (3,5 + 7,5) = 31,82%
    expect(r.breakEvenWinRatePct).toBeCloseTo((3.5 / 11) * 100, 10)
  })

  test('sem alvo não inventa relação risco/retorno', () => {
    const r = computePosition({ capital: 1_000, riskPct: 1, entry: 10, stop: 9 })
    expect(r.rewardRiskRatio).toBeNull()
    expect(r.potentialProfit).toBeNull()
    expect(r.breakEvenWinRatePct).toBeNull()
  })

  test('capital pequeno para 1 ação resulta em quantidade zero com aviso', () => {
    const r = computePosition({ capital: 500, riskPct: 1, entry: 100, stop: 95 })
    expect(r.qtyByRisk).toBe(1) // 5 / 5
    expect(r.qtyByCap).toBe(1) // 100 / 100 (teto padrão de 20% = R$ 100)
    expect(r.qty).toBe(1)
    const none = computePosition({ capital: 100, riskPct: 0.5, entry: 80, stop: 75, maxPositionPct: 20 })
    expect(none.qty).toBe(0)
    expect(none.riskAmount).toBe(0)
    expect(none.warnings.some(w => w.includes('Nenhuma ação'))).toBe(true)
  })

  test('avisos de risco alto e stop distante', () => {
    const r = computePosition({ capital: 10_000, riskPct: 6, entry: 100, stop: 60, maxPositionPct: 100 })
    expect(r.warnings.some(w => w.includes('acima de 5%'))).toBe(true)
    expect(r.warnings.some(w => w.includes('Stop distante'))).toBe(true)
  })

  test('validação rejeita stop acima da entrada, alvo abaixo e números fora dos limites', () => {
    const base = { capital: '50000', riskPct: '1', entry: '38.5', stop: '35', maxPositionPct: '20', target: '46' }
    expect(positionQuerySchema.safeParse(base).success).toBe(true)
    const negative = positionQuerySchema.safeParse({ ...base, stop: '40' })
    expect(negative.success).toBe(false)
    if (!negative.success) expect(negative.error.issues.some(i => i.path[0] === 'stop')).toBe(true)
    const badTarget = positionQuerySchema.safeParse({ ...base, target: '38' })
    expect(badTarget.success).toBe(false)
    const badRisk = positionQuerySchema.safeParse({ ...base, riskPct: '20' })
    expect(badRisk.success).toBe(false)
    const badCapital = positionQuerySchema.safeParse({ ...base, capital: 'abc' })
    expect(badCapital.success).toBe(false)
    const blankOptional = positionQuerySchema.safeParse({ ...base, target: '', maxPositionPct: '' })
    expect(blankOptional.success).toBe(true)
  })
})
