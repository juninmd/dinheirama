import { describe, expect, test } from 'bun:test'
import { drawdownEpisodes, summarizeDrawdowns } from './drawdown.ts'

describe('episódios de drawdown', () => {
  const dates = ['d0', 'd1', 'd2', 'd3', 'd4', 'd5', 'd6']

  test('pico, vale, recuperação e episódio em curso', () => {
    const equity = [100, 120, 90, 110, 80, 130, 125]
    const episodes = drawdownEpisodes(dates, equity)
    expect(episodes.length).toBe(2)

    const closed = episodes[0]!
    expect(closed.peakDate).toBe('d1')
    expect(closed.troughDate).toBe('d4')
    expect(closed.recoveryDate).toBe('d5')
    expect(closed.depth).toBeCloseTo(80 / 120 - 1, 10)
    expect(closed.declineDays).toBe(3)
    expect(closed.recoveryDays).toBe(1)
    expect(closed.totalDays).toBe(4)
    expect(closed.ongoing).toBe(false)

    const open = episodes[1]!
    expect(open.peakDate).toBe('d5')
    expect(open.troughDate).toBe('d6')
    expect(open.recoveryDate).toBeNull()
    expect(open.recoveryDays).toBeNull()
    expect(open.totalDays).toBeNull()
    expect(open.ongoing).toBe(true)
  })

  test('resumo: piores episódios primeiro, drawdown atual, tempo em queda e maior recuperação', () => {
    const equity = [100, 120, 90, 110, 80, 130, 125]
    const s = summarizeDrawdowns(dates, equity, 1)
    expect(s.episodes).toBe(2)
    expect(s.top.length).toBe(1)
    expect(s.top[0]!.depth).toBeCloseTo(80 / 120 - 1, 10)
    expect(s.currentDrawdown).toBeCloseTo(125 / 130 - 1, 10)
    expect(s.timeInDrawdownPct).toBeCloseTo(4 / 7, 10)
    expect(s.longestRecoveryDays).toBe(1)
  })

  test('série sempre crescente não tem drawdown', () => {
    const datesUp = ['a', 'b', 'c', 'd']
    const s = summarizeDrawdowns(datesUp, [10, 11, 12, 13])
    expect(s.episodes).toBe(0)
    expect(s.top).toEqual([])
    expect(s.currentDrawdown).toBe(0)
    expect(s.timeInDrawdownPct).toBe(0)
    expect(s.longestRecoveryDays).toBeNull()
  })

  test('recuperar exatamente o pico fecha o episódio; série plana não gera episódio', () => {
    const flat = drawdownEpisodes(['a', 'b', 'c', 'd'], [100, 100, 100, 100])
    expect(flat).toEqual([])

    const exact = drawdownEpisodes(['a', 'b', 'c', 'd'], [100, 80, 100, 110])
    expect(exact.length).toBe(1)
    expect(exact[0]!.recoveryDate).toBe('c')
    expect(exact[0]!.depth).toBeCloseTo(-0.2, 10)
    expect(exact[0]!.recoveryDays).toBe(1)
    expect(exact[0]!.totalDays).toBe(2)
  })

  test('entradas vazias ou curtas retornam resumo neutro', () => {
    expect(drawdownEpisodes([], [])).toEqual([])
    expect(summarizeDrawdowns([], [])).toEqual({ top: [], episodes: 0, currentDrawdown: 0, timeInDrawdownPct: 0, longestRecoveryDays: null })
    expect(summarizeDrawdowns(['a'], [100]).episodes).toBe(0)
  })
})
