import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import * as path from 'path'
import { createDemoFetch, createDemoYahoo } from './demo-data.ts'
import { createYahooMarketData } from './quant/data.ts'
import { createQuantService } from './quant/service.ts'
import { MARKET_UNIVERSE } from './quant/universe.ts'

const NOW = Date.parse('2026-06-15T15:00:00Z')

describe('dados de demonstração', () => {
  test('repetem os mesmos números no mesmo dia e respeitam o período pedido', async () => {
    const a = await createDemoYahoo(() => NOW).chart('PETR4.SA', { period1: '2026-01-01' })
    const b = await createDemoYahoo(() => NOW).chart('PETR4.SA', { period1: '2026-01-01' })
    expect(a).toEqual(b)
    expect(a.quotes[0]!.date.toISOString().slice(0, 10)).toBe('2026-01-01')
    expect(a.quotes.at(-1)!.date.toISOString().slice(0, 10)).toBe('2026-06-15')
    for (const bar of a.quotes) {
      expect(bar.low).toBeLessThanOrEqual(bar.close)
      expect(bar.high).toBeGreaterThanOrEqual(bar.close)
    }
  })

  test('ativo fora do universo não ganha número inventado', async () => {
    const yahoo = createDemoYahoo(() => NOW)
    expect(await yahoo.quote('XXXX3.SA')).toBeUndefined()
    expect(yahoo.chart('XXXX3.SA', { period1: '2026-01-01' })).rejects.toThrow('não existe')
  })

  test('recusa qualquer endereço que o app não use na demonstração', async () => {
    const demoFetch = createDemoFetch(() => NOW)
    expect(demoFetch('https://api.telegram.org/bot1/sendMessage')).rejects.toThrow('não acessa a rede')
    expect((await demoFetch('https://api.bcb.gov.br/dados/serie/bcdata.sgs.12/dados')).status).toBe(200)
  })

  test('alimenta a tabela de fatores do universo inteiro', async () => {
    const data = createYahooMarketData(createDemoYahoo(), { fetchFn: createDemoFetch() as typeof fetch })
    const service = createQuantService({ data, universe: MARKET_UNIVERSE, riskFreeAnnual: 0.105, getPit: () => null, getUniverseHistory: () => null, log: () => {} })
    const table = await service.getFactorTable()
    expect(table!.rows).toHaveLength(MARKET_UNIVERSE.length)
    for (const row of table!.rows) expect(row.score).not.toBeNull()
  })
})

describe('bun run demo', () => {
  let proc: ReturnType<typeof Bun.spawn>
  let base = ''

  beforeAll(async () => {
    proc = Bun.spawn(['bun', 'demo.ts'], {
      cwd: import.meta.dir,
      // PORT=0 deixa o sistema escolher uma porta livre
      env: { ...process.env, PORT: '0', TELEGRAM_BOT_TOKEN: 'falso', TELEGRAM_CHAT_ID: '1', LITELLM_API_KEY: 'falso', ALERTS_DIR: path.join(import.meta.dir, 'nao-usar') },
      stdout: 'pipe',
      stderr: 'ignore',
    })
    const decoder = new TextDecoder()
    let output = ''
    for await (const chunk of proc.stdout as ReadableStream<Uint8Array>) {
      output += decoder.decode(chunk)
      const match = /\[demo\].*(http:\/\/localhost:\d+)/.exec(output)
      if (match) {
        base = match[1]!
        break
      }
    }
  })
  afterAll(() => proc.kill())

  test('ignora credenciais do ambiente e marca toda resposta da API', async () => {
    const res = await fetch(`${base}/api/integrations/status`)
    expect(res.headers.get('x-dinheirama-demo')).toBe('1')
    const { integrations } = (await res.json()) as any
    expect(integrations.telegram.configured).toBe(false)
    expect(integrations.llm.configured).toBe(false)
  })

  test('responde cotação de exemplo e 404 para ativo desconhecido', async () => {
    const quote = (await (await fetch(`${base}/api/quote/PETR4.SA`)).json()) as any
    expect(quote.shortName).toBe('PETR4.SA (exemplo)')
    expect((await fetch(`${base}/api/quote/XXXX3.SA`)).status).not.toBe(200)
  })
})
