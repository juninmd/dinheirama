// Modo de demonstração: `bun run demo`. Sobe o app inteiro com dados sintéticos e sem nenhuma chamada externa.
// Serve para conhecer as telas, desenvolver sem rede e tirar prints. Nenhum número exibido é real.

import * as path from 'path'
import { DEMO_NEWS_FEED, DEMO_PAPER_FEED, createDemoFetch, createDemoYahoo } from './demo-data.ts'
import { setMarketSource } from './market-source.ts'

// O Bun carrega o .env sozinho: tira daqui tudo que falaria com o mundo real antes de importar o servidor.
for (const name of ['TELEGRAM_BOT_TOKEN', 'TELEGRAM_CHAT_ID', 'LITELLM_API_KEY', 'FAST_NEWS_URL', 'BRAPI_TOKEN']) delete process.env[name]
process.env.MARKET_NEWS_FEEDS = DEMO_NEWS_FEED
process.env.PAPER_FEEDS = DEMO_PAPER_FEED

// Alertas, IPS e diário da demonstração ficam separados dos seus.
const dataDir = path.join(import.meta.dir, '..', 'data', 'demo')
process.env.ALERTS_DIR = dataDir
process.env.QUANT_DATA_DIR = dataDir

globalThis.fetch = createDemoFetch() as typeof fetch
setMarketSource({ yahoo: createDemoYahoo() as any, demo: true })

const { default: server } = await import('./index.ts')
// PORT=0 pede uma porta livre ao sistema (usado no teste)
const { port } = Bun.serve({ ...server, port: process.env.PORT === '0' ? 0 : server.port })
console.log(`[demo] Dados sintéticos em http://localhost:${port}`)
