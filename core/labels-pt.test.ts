import { describe, expect, test } from 'bun:test'
import { impactLabel, riskLabel, withPtLabels } from './labels-pt.ts'
import { formatMessage } from './telegram-daily.ts'

const asset = (ticker: string, score: number, risk: string, impact: string) => ({
  ticker, name: ticker, assetClass: 'stock', thesis: '', price: 10, change: 1, historyChange: 2, volume: 1, rsi: 50, score, action: 'hold',
  risk, newsImpact: { label: impact, score: 0, summary: '' }, signals: [], rationale: [],
})

describe('rótulos em português para texto', () => {
  test('todo código da API tem rótulo e valor desconhecido não vira leitura', () => {
    expect(['low', 'medium', 'high'].map(riskLabel)).toEqual(['baixo', 'médio', 'alto'])
    expect(['bullish', 'bearish', 'neutral'].map(impactLabel)).toEqual(['positivo', 'negativo', 'neutro'])
    expect([null, undefined, 'xyz'].flatMap(v => [riskLabel(v), impactLabel(v)])).toEqual(Array(6).fill('não calculado'))
  })

  test('traduz numa cópia: o código original da API não muda', () => {
    const original = asset('AAAA3.SA', 90, 'low', 'bullish')
    expect(withPtLabels(original)).toMatchObject({ risk: 'baixo', newsImpact: { label: 'positivo', score: 0 } })
    expect(original).toMatchObject({ risk: 'low', newsImpact: { label: 'bullish' } })
  })

  test('resumo diário do Telegram sai sem código em inglês', () => {
    const portfolio = [asset('AAAA3.SA', 90, 'low', 'neutral'), asset('BBBB3.SA', 50, 'medium', 'bullish'), asset('CCCC3.SA', 10, 'high', 'bearish')]
    const message = formatMessage({ portfolio, recommendation: 'Texto.', aiSource: 'fallback', monteCarlo: null, tickersAnalyzed: 3, timestamp: '' } as unknown as Parameters<typeof formatMessage>[0])
    expect(message).toContain('risco baixo | impacto neutro/0')
    expect(message).toContain('risco médio | impacto positivo/0')
    expect(message).toContain('risco alto | impacto negativo/0')
    expect(message).not.toMatch(/\b(low|medium|high|bullish|bearish|neutral)\b/)
  })
})
