// Dados sintéticos do modo de demonstração. Nada aqui é cotação, balanço ou notícia real: tudo sai de um gerador
// pseudoaleatório com semente pelo ticker, então os números se repetem a cada execução no mesmo dia.

import { createRandom } from './monte-carlo.ts'
import { MARKET_UNIVERSE } from './quant/universe.ts'

const DAY = 864e5
const START = Date.parse('2015-01-02T13:00:00Z')

interface DemoBar {
  date: Date
  open: number
  high: number
  low: number
  close: number
  adjclose: number
  volume: number
}

function seedOf(text: string): number {
  let hash = 2166136261
  for (const ch of text) hash = Math.imul(hash ^ ch.charCodeAt(0), 16777619)
  return hash >>> 0
}

function gaussian(rand: () => number): number {
  return Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand())
}

function businessDays(until: number): Date[] {
  const out: Date[] = []
  for (let t = START; t <= until; t += DAY) {
    const dow = new Date(t).getUTCDay()
    if (dow !== 0 && dow !== 6) out.push(new Date(t))
  }
  return out
}

const round = (value: number, digits = 2): number => Number(value.toFixed(digits))

export function createDemoYahoo(now: () => number = Date.now) {
  const known = new Set(MARKET_UNIVERSE.map(asset => asset.ticker))
  const cache = new Map<string, DemoBar[]>()
  let day = ''

  function bars(ticker: string): DemoBar[] {
    const today = new Date(now()).toISOString().slice(0, 10)
    if (today !== day) {
      cache.clear()
      day = today
    }
    const hit = cache.get(ticker)
    if (hit) return hit

    const market = createRandom(seedOf('mercado'))
    const own = createRandom(seedOf(ticker))
    const isIndex = ticker.startsWith('^')
    const beta = isIndex ? 1 : 0.6 + own() * 0.7
    const drift = isIndex ? 0.00035 : 0.0001 + own() * 0.0006
    const vol = isIndex ? 0.002 : 0.009 + own() * 0.013
    let close = isIndex ? 50_000 : 12 + own() * 30

    const series = businessDays(now()).map(date => {
      const open = close
      const shock = beta * 0.0095 * gaussian(market) + vol * gaussian(own)
      close = Math.max(1, close * Math.exp(drift - vol ** 2 / 2 + shock))
      const spread = close * (0.004 + own() * 0.01)
      const value = round(close)
      return {
        date,
        open: round(open),
        high: round(Math.max(open, close) + spread),
        low: round(Math.max(0.5, Math.min(open, close) - spread)),
        close: value,
        adjclose: value,
        volume: Math.round(2e6 + own() * 9e6),
      }
    })
    cache.set(ticker, series)
    return series
  }

  function since(ticker: string, period1: unknown): DemoBar[] {
    const from = new Date(period1 as string).getTime()
    return bars(ticker).filter(bar => !(bar.date.getTime() < from))
  }

  function assertKnown(ticker: string): void {
    if (!known.has(ticker) && !ticker.startsWith('^')) throw new Error(`${ticker} não existe nos dados de demonstração`)
  }

  function quoteOne(symbol: string) {
    if (!known.has(symbol)) return undefined
    const series = bars(symbol)
    const last = series.at(-1)!
    const previous = series.at(-2)!
    return {
      symbol,
      shortName: `${symbol} (exemplo)`,
      currency: 'BRL',
      regularMarketPrice: last.close,
      regularMarketPreviousClose: previous.close,
      regularMarketChangePercent: round((last.close / previous.close - 1) * 100),
      regularMarketVolume: last.volume,
    }
  }

  function company(ticker: string) {
    const rand = createRandom(seedOf(`${ticker}:balanco`))
    const price = bars(ticker).at(-1)!.close
    const shares = 1e9 + rand() * 5e9
    const marketCap = price * shares
    const pe = 5 + rand() * 20
    const pb = 0.7 + rand() * 3.5
    const netIncome = marketCap / pe
    const equity = marketCap / pb
    const margin = 0.08 + rand() * 0.22
    const revenue = netIncome / margin
    const ebit = netIncome * 1.45
    const debt = equity * (0.2 + rand() * 0.9)
    const growth = -0.04 + rand() * 0.2
    return { rand, price, shares, marketCap, pe, pb, netIncome, equity, margin, revenue, ebit, debt, cash: debt * 0.35, growth, payout: 0.25 + rand() * 0.4 }
  }

  return {
    async quote(symbols: string | string[]) {
      return Array.isArray(symbols) ? symbols.map(quoteOne).filter(Boolean) : quoteOne(symbols)
    },
    async historical(symbol: string, options: { period1: unknown }) {
      assertKnown(symbol)
      return since(symbol, options.period1).map(({ adjclose, ...bar }) => ({ ...bar, adjClose: adjclose }))
    },
    async chart(symbol: string, options: { period1: unknown }) {
      assertKnown(symbol)
      return { meta: { symbol, currency: 'BRL' }, quotes: since(symbol, options.period1) }
    },
    async quoteSummary(symbol: string) {
      assertKnown(symbol)
      const c = company(symbol)
      return {
        price: { regularMarketPrice: c.price, marketCap: c.marketCap },
        summaryDetail: { trailingPE: c.pe, dividendYield: c.payout / c.pe, payoutRatio: c.payout, marketCap: c.marketCap, beta: 0.7 + c.rand() * 0.6 },
        defaultKeyStatistics: { enterpriseValue: c.marketCap + c.debt - c.cash, priceToBook: c.pb, trailingEps: c.price / c.pe, bookValue: c.price / c.pb },
        financialData: {
          currentPrice: c.price, totalDebt: c.debt, totalCash: c.cash, ebitda: c.ebit * 1.25, returnOnEquity: c.netIncome / c.equity,
          currentRatio: 0.9 + c.rand() * 1.2, debtToEquity: (c.debt / c.equity) * 100, freeCashflow: c.netIncome * 0.8,
          operatingMargins: c.margin * 1.45, grossMargins: Math.min(0.75, c.margin * 2.2), revenueGrowth: c.growth, earningsGrowth: c.growth,
        },
      }
    },
    async fundamentalsTimeSeries(symbol: string) {
      assertKnown(symbol)
      const c = company(symbol)
      const lastYear = new Date(now()).getUTCFullYear() - 1
      return [0, 1, 2, 3].map(age => {
        const scale = (1 + c.growth) ** -age
        const noise = 1 + (c.rand() - 0.5) * 0.08
        const netIncome = c.netIncome * scale * noise
        const totalAssets = (c.equity + c.debt) * 1.5 * scale
        return {
          date: new Date(Date.UTC(lastYear - age, 11, 31)),
          totalRevenue: c.revenue * scale, grossProfit: c.revenue * scale * Math.min(0.75, c.margin * 2.2) * noise, netIncome,
          EBIT: c.ebit * scale * noise, totalAssets, currentAssets: totalAssets * 0.35, currentLiabilities: totalAssets * 0.35 / (1.1 + c.rand() * 0.5),
          longTermDebt: c.debt * scale, ordinarySharesNumber: c.shares, operatingCashFlow: netIncome * 1.25, capitalExpenditure: -netIncome * 0.45,
          stockholdersEquity: c.equity * scale,
        }
      })
    },
  }
}

export const DEMO_NEWS_FEED = 'https://noticias.demo.invalid/rss'
export const DEMO_PAPER_FEED = 'https://papers.demo.invalid/arxiv'

const rss = (titles: Array<[title: string, summary: string]>, date: string): string =>
  `<rss><channel>${titles.map(([title, summary]) => `<item><title>${title}</title><description>${summary}</description><pubDate>${date}</pubDate></item>`).join('')}</channel></rss>`

/** Substitui o `fetch` global na demonstração: responde só às fontes que o app consulta e recusa o resto. */
export function createDemoFetch(now: () => number = Date.now) {
  return async (input: string | URL | Request): Promise<Response> => {
    const url = new URL(input instanceof Request ? input.url : String(input))
    const date = new Date(now()).toUTCString()

    if (url.hostname === 'api.bcb.gov.br') {
      // taxa constante de exemplo, no formato da série 12 do SGS
      const rows = businessDays(now()).map(d => {
        const [y, m, dd] = d.toISOString().slice(0, 10).split('-')
        return { data: `${dd}/${m}/${y}`, valor: '0.040000' }
      })
      return Response.json(rows)
    }
    if (url.href === DEMO_NEWS_FEED) {
      return new Response(rss([
        ['[Exemplo] PETR4 com lucro acima do esperado no trimestre', 'Notícia fictícia para mostrar a leitura de impacto positivo.'],
        ['[Exemplo] VALE3 cita queda no volume embarcado', 'Notícia fictícia para mostrar a leitura de impacto negativo.'],
        ['[Exemplo] Agenda da semana na bolsa', 'Notícia fictícia sem impacto definido.'],
      ], date))
    }
    if (url.href === DEMO_PAPER_FEED) {
      return new Response(rss([
        ['[Exemplo] Momentum e custos de transação em carteiras concentradas', 'Resumo fictício de artigo.'],
        ['[Exemplo] Estimadores encolhidos de covariância em amostras curtas', 'Resumo fictício de artigo.'],
      ], date))
    }
    throw new Error(`Modo de demonstração não acessa a rede (${url.hostname})`)
  }
}
