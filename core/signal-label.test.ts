import { describe, expect, test } from 'bun:test'
import { buildTrainingDrills } from './index.ts'
import { signalLabel } from './signal-label.ts'
import { formatMessage } from './telegram-daily.ts'

const ORDER = /\b(buy|sell|hold|compr\w*|vend\w*|manter)\b/i

const asset = (ticker: string, score: number, action: 'buy' | 'hold' | 'sell') => ({
  ticker, name: ticker, assetClass: 'stock' as const, thesis: '', price: 10, change: 1, historyChange: 2, volume: 1, rsi: 50, score, action,
  risk: 'low' as const, newsImpact: { label: 'neutral' as const, score: 0, summary: 'Sem sinais externos.' }, signals: [], rationale: [`Posto ${score}/100 no universo.`],
})
const portfolio = [asset('AAAA3.SA', 90, 'buy'), asset('BBBB3.SA', 50, 'hold'), asset('CCCC3.SA', 10, 'sell')]

describe('regra zero: o sinal descreve, não manda', () => {
  test('códigos viram leitura; valor desconhecido não vira sinal', () => {
    expect(['buy', 'HOLD', 'sell'].map(signalLabel)).toEqual(['favorável', 'neutro', 'desfavorável'])
    expect([null, undefined, '', 'xyz'].map(signalLabel)).toEqual(Array(4).fill('sem leitura'))
  })

  test('resumo diário do Telegram não diz compre nem venda', () => {
    const message = formatMessage({ portfolio, recommendation: 'Texto.', aiSource: 'fallback', monteCarlo: null, tickersAnalyzed: 3, timestamp: '' } as unknown as Parameters<typeof formatMessage>[0])
    expect(message).toContain('<b>AAAA3.SA</b> — favorável, 90/100')
    expect(message).not.toMatch(ORDER)
  })

  test('treino pergunta a leitura e não entrega a resposta no contexto', () => {
    const drills = buildTrainingDrills(portfolio as unknown as Parameters<typeof buildTrainingDrills>[0])
    expect(drills).toHaveLength(3)
    for (const drill of drills) {
      expect(`${drill.prompt} ${drill.answer}`).not.toMatch(ORDER)
      expect(drill.context.join(' ')).not.toMatch(/buy|sell|hold|favorável|neutro/)
    }
    expect(drills[0]?.answer).toContain('Leitura do modelo: favorável.')
    expect(drills[0]?.expectedDecision).toBe('buy')
  })
})
