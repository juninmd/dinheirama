import { describe, expect, test } from 'bun:test'
import { computeRebalance, parseRebalancePositions, rebalanceRequestSchema } from './rebalance.ts'

describe('parseRebalancePositions', () => {
  test('aceita cabeçalho, comentários, tab e números em pt-BR', () => {
    const text = [
      '# minha carteira',
      'ticker;quantidade;preço;meta (%)',
      'PETR4;100;38,50;40',
      'VALE3\t50\t61,20\t30',
      'ITSA4,300,10.40,20',
      'BOVA11;10;1.280,00;10',
    ].join('\n')
    const { positions, errors } = parseRebalancePositions(text)
    expect(errors).toEqual([])
    expect(positions).toEqual([
      { ticker: 'PETR4', qty: 100, price: 38.5, targetWeight: 40 },
      { ticker: 'VALE3', qty: 50, price: 61.2, targetWeight: 30 },
      { ticker: 'ITSA4', qty: 300, price: 10.4, targetWeight: 20 },
      { ticker: 'BOVA11', qty: 10, price: 1280, targetWeight: 10 },
    ])
  })

  test('explica erros por linha, ticker repetido e soma das metas', () => {
    const badLine = parseRebalancePositions('PETR4;100;38,50\nVALE3;abc;61,20;30')
    expect(badLine.errors).toHaveLength(2)
    expect(badLine.errors[0]).toContain('Linha 1')
    expect(badLine.errors[1]).toContain('Linha 2')

    const dup = parseRebalancePositions('PETR4;10;38,50;50\npetr4;5;38,50;50')
    expect(dup.errors[0]).toContain('ticker repetido')

    const sum = parseRebalancePositions('PETR4;10;38,50;30\nVALE3;5;61,20;30')
    expect(sum.errors[0]).toContain('somar 100%')
    expect(sum.errors[0]).toContain('60,00')
  })

  test('rejeita meta fora de 0–100 e preço zero', () => {
    const { errors } = parseRebalancePositions('PETR4;10;0;120')
    expect(errors).toHaveLength(1)
    expect(errors[0]).toContain('preço')
    expect(errors[0]).toContain('meta')
  })
})

describe('rebalanceRequestSchema', () => {
  const base = { ticker: 'PETR4', qty: 100, price: 30, targetWeight: 100 }

  test('valida soma das metas, ticker repetido e ausência de capital', () => {
    const badSum = rebalanceRequestSchema.safeParse({ positions: [{ ...base, targetWeight: 90 }] })
    expect(badSum.success).toBe(false)

    const dup = rebalanceRequestSchema.safeParse({
      positions: [base, { ...base, ticker: 'petr4', targetWeight: 50 }],
    })
    expect(dup.success).toBe(false)

    const empty = rebalanceRequestSchema.safeParse({
      positions: [{ ...base, qty: 0, targetWeight: 100 }],
      contribution: 0,
    })
    expect(empty.success).toBe(false)
  })

  test('aplica padrões de aporte zero, banda zero e vendas permitidas', () => {
    const parsed = rebalanceRequestSchema.parse({ positions: [base] })
    expect(parsed.contribution).toBe(0)
    expect(parsed.bandPct).toBe(0)
    expect(parsed.allowSells).toBe(true)
  })
})

describe('computeRebalance', () => {
  test('aporte entra nas metas e arredonda compras para ações inteiras', () => {
    const input = rebalanceRequestSchema.parse({
      positions: [
        { ticker: 'PETR4', qty: 100, price: 30, targetWeight: 50 },
        { ticker: 'VALE3', qty: 50, price: 60, targetWeight: 50 },
      ],
      contribution: 1000,
    })
    const r = computeRebalance(input)
    expect(r.totalCurrent).toBe(6000)
    expect(r.totalAfter).toBe(7000)
    expect(r.buysValue).toBe(960)
    expect(r.sellsValue).toBe(0)
    expect(r.cashLeftover).toBeCloseTo(40, 10)
    expect(r.rows.map(row => [row.ticker, row.action, row.tradeQty])).toEqual([
      ['PETR4', 'buy', 16],
      ['VALE3', 'buy', 8],
    ])
    expect(r.rows[0]!.afterQty).toBe(116)
    expect(r.rows[0]!.driftPctPoints).toBeCloseTo((3000 / 7000) * 100 - 50, 10)
    expect(r.warnings.join(' ')).toContain('Sobra de caixa')
    expect(r.warnings.join(' ')).not.toContain('tributadas')
  })

  test('vende o sobrepeso e compra o subpeso, avisando sobre IR e custos', () => {
    const input = rebalanceRequestSchema.parse({
      positions: [
        { ticker: 'PETR4', qty: 100, price: 30, targetWeight: 40 },
        { ticker: 'VALE3', qty: 100, price: 20, targetWeight: 60 },
      ],
    })
    const r = computeRebalance(input)
    expect(r.rows[0]).toMatchObject({ ticker: 'PETR4', action: 'sell', tradeQty: -33 })
    expect(r.rows[1]).toMatchObject({ ticker: 'VALE3', action: 'buy', tradeQty: 49 })
    expect(r.sellsValue).toBe(990)
    expect(r.buysValue).toBe(980)
    expect(r.cashLeftover).toBeCloseTo(10, 10)
    expect(r.investedAfter).toBeCloseTo(4990, 10)
    expect(r.warnings.join(' ')).toContain('tributadas')
  })

  test('reduz compras proporcionalmente quando o caixa das vendas arredondadas não cobre o planejado', () => {
    const input = rebalanceRequestSchema.parse({
      positions: [
        { ticker: 'AAA3', qty: 10, price: 340, targetWeight: 50 },
        { ticker: 'BBB3', qty: 100, price: 10, targetWeight: 50 },
      ],
    })
    const r = computeRebalance(input)
    expect(r.sellsValue).toBe(1020)
    expect(r.buysValue).toBe(1020)
    expect(r.cashLeftover).toBeCloseTo(0, 10)
    expect(r.warnings.join(' ')).toContain('reduzidas proporcionalmente')
  })

  test('banda de tolerância evita giro em desvios pequenos', () => {
    const input = rebalanceRequestSchema.parse({
      positions: [
        { ticker: 'PETR4', qty: 100, price: 10, targetWeight: 50 },
        { ticker: 'VALE3', qty: 101, price: 10, targetWeight: 50 },
      ],
      bandPct: 1,
    })
    const r = computeRebalance(input)
    expect(r.tradedValue).toBe(0)
    expect(r.rows.every(row => row.action === 'hold')).toBe(true)
    expect(r.maxDriftPctPoints).toBeCloseTo(0.2488, 3)
    expect(r.warnings.join(' ')).toContain('Nenhum ajuste necessário')
  })

  test('modo aporte não vende sobrepeso e direciona o dinheiro ao ativo abaixo da meta', () => {
    const input = rebalanceRequestSchema.parse({
      positions: [
        { ticker: 'PETR4', qty: 100, price: 10, targetWeight: 50 },
        { ticker: 'VALE3', qty: 20, price: 10, targetWeight: 50 },
      ],
      contribution: 400,
      allowSells: false,
    })
    const r = computeRebalance(input)
    expect(r.rows[0]).toMatchObject({ ticker: 'PETR4', action: 'hold', tradeQty: 0 })
    expect(r.rows[1]).toMatchObject({ ticker: 'VALE3', action: 'buy', tradeQty: 40 })
    expect(r.sellsValue).toBe(0)
    expect(r.buysValue).toBe(400)
    expect(r.warnings.join(' ')).toContain('Modo aporte: PETR4')
  })

  test('avisa quando o ajuste é menor que 1 ação e não inventa trade', () => {
    const input = rebalanceRequestSchema.parse({
      positions: [{ ticker: 'PETR4', qty: 0, price: 1000, targetWeight: 100 }],
      contribution: 500,
    })
    const r = computeRebalance(input)
    expect(r.tradedValue).toBe(0)
    expect(r.rows[0]).toMatchObject({ action: 'hold', tradeQty: 0 })
    expect(r.warnings.join(' ')).toContain('menor que 1 ação')
  })
})
