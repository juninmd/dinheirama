// Fonte de dados de mercado do processo. O padrão é o Yahoo real; só `demo.ts` a troca, antes de importar index.ts.
// Não existe variável de ambiente para isso de propósito: um deploy não pode cair em dados sintéticos por engano.

import YahooFinance from 'yahoo-finance2'

export type YahooClient = Pick<InstanceType<typeof YahooFinance>, 'quote' | 'historical' | 'chart' | 'quoteSummary' | 'fundamentalsTimeSeries'>

export interface MarketSource {
  yahoo: YahooClient
  /** true = números sintéticos: a API marca toda resposta e o painel mostra o aviso fixo. */
  demo: boolean
}

let source: MarketSource | null = null

export function setMarketSource(next: MarketSource): void {
  source = next
}

export function getMarketSource(): MarketSource {
  source ??= { yahoo: new YahooFinance({ suppressNotices: ['yahooSurvey'] }), demo: false }
  return source
}
