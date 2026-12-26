# core

Backend Hono do Dinheirama.

## Rodar

```bash
bun install
bun run start
```

### Demonstração sem rede

```bash
bun run demo                 # API na porta 3000 com dados sintéticos
cd ../web && bun run dev     # painel em http://localhost:5173
```

`demo.ts` troca o Yahoo, o BCB e os feeds por geradores (`demo-data.ts`) e recusa qualquer outro endereço. Ele também ignora as credenciais do `.env` (Telegram, LiteLLM, fast-news, brapi) e grava em `data/demo`. Cada resposta da API leva o cabeçalho `x-dinheirama-demo` e o painel mostra um aviso que acompanha a rolagem: **todos os números são sintéticos**. Não há variável de ambiente que ligue esse modo em `index.ts`. A verificação periódica de alertas não roda na demonstração.

## Rotas e autenticação

Rotas de escrita (`/api/ips`, `/api/journal`, `/api/fundamentals`, `/api/universe`, `/api/tax`, `/api/alerts` e `/api/training/*`) exigem `ADMIN_TOKEN` via `Authorization: Bearer <token>` ou `x-admin-token`; `POST /api/analyze` é a única escrita pública (só lê e usa cache). Sem `ADMIN_TOKEN`, escritas retornam 403; token inválido, 401. Escritas de outra origem são bloqueadas e o corpo é limitado.

## Endpoints

- `GET /health`
- `GET /api/quote/:ticker` para ações B3 (`PETR4.SA`)
- `GET /api/history/:ticker` para ações B3
- `POST /api/analyze` com `{ "ticker": "PETR4.SA" }`
- `GET /api/portfolio` para radar de ações
- `GET /api/montecarlo/:ticker?days=21&sims=5000&engine=bootstrap|gbm` para a distribuição simulada do ativo
- `GET /api/portfolio/montecarlo?days=21&sims=4000` para a alocação ótima por Monte Carlo (agressiva, Sharpe e defensiva)
- `GET /api/training` para cenários de treino baseados no radar
- `POST /api/training/collect`, `POST /api/training/retrain`, `GET /api/model/status` coleta, treino e estado do modelo
- `GET /api/predict?ticker=PETR4.SA` predição do modelo de ML
- `GET /api/research/:ticker` para notícias, fast-news e papers/arXiv com impacto estimado
- `GET /api/alerts`, `POST /api/alerts`, `PUT /api/alerts/:id/toggle`, `DELETE /api/alerts/:id`, `GET /api/alerts/history`, `POST /api/alerts/clear-history`, `POST /api/alerts/test-telegram`
- `GET /api/integrations/status` para conferir envs e pendências 24h sem expor segredos

### Camada quantitativa (`quant/`)

- `GET /api/factors` ranking multifator (valor, qualidade, momentum, baixa vol), Graham, Piotroski
- `GET /api/backtest?years=8&topN=8&costs=1&tax=1` estratégias bruto vs líquido, vs Ibovespa/CDI, Sharpe deflacionado, robustez walk-forward, ressalvas
- `GET /api/portfolio/construct?method=hrp|erc|ivol|minvar|meanvar|bl&maxWeight=0.15&maxSector=0.35&stress=1` carteira robusta, estresse e aderência ao IPS
- `GET /api/risk/position?capital=&riskPct=&entry=&stop=` dimensionamento de posição pelo risco do stop (opcionais: `maxPositionPct`, `target`)
- `GET /api/valuation/:ticker` DCF/DDM com cenários e sensibilidade
- `GET|PUT|DELETE /api/ips` perfil do investidor (IPS) e restrições derivadas
- `GET|POST /api/journal`, `DELETE /api/journal/:id`, `POST /api/journal/resolve`, `GET /api/journal/calibration` diário de decisões e calibração (Brier)
- `POST /api/fundamentals/cvm/sync` (`{from,to}`), `PUT|GET /api/fundamentals/pit` fundamentos ponto-no-tempo (CVM DFP+FCA ou CSV `ticker,asOf,availableAt,...`)
- `PUT|GET|DELETE /api/universe/history` pertencimento histórico ao universo (CSV `ticker,from,to`)
- `GET /api/universe` setores por ticker
- `POST /api/tax/report`, `POST /api/tax/report/csv`, `GET /api/tax/rules`, `GET /api/tax/proventos` calculadora de IR (swing, day trade, ETF, FII), JCP e dividendos

Metodologia, premissas e limitações: [`../docs/METODOLOGIA.md`](../docs/METODOLOGIA.md). Projeto pessoal e educacional; não é recomendação de investimento.

## Env

- Veja `.env.example`.
- `LITELLM_BASE_URL`, `LITELLM_API_KEY`, `LLM_MODEL`, `LLM_MAX_TOKENS`, `LLM_TIMEOUT_MS`
- `ADMIN_TOKEN` (obrigatório para escritas; vazio = 403)
- `FAST_NEWS_URL`, `MARKET_NEWS_FEEDS`, `PAPER_FEEDS`
- `BRAPI_TOKEN` (opcional; fallback de cotações da B3 quando o Yahoo falha)
- `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, `NOTIFY_UTC_HOUR`, `API_BASE`
- `ALERTS_DIR`, `ALERT_CHECK_INTERVAL_MS`, `MC_LOOKBACK_DAYS`, `MC_RISK_FREE_RATE`
- `PORT`, `QUANT_DATA_DIR`, `DCF_RISK_FREE`, `DCF_EQUITY_RISK_PREMIUM`, `ALLOWED_ORIGINS`
- `TRAINING_DATA_DIR`, `MODEL_DIR`, `TRAINING_COLLECT_CMD`, `TRAINING_RETRAIN_CMD`

## Testes

```bash
bun test
```

## Desempenho e cache

- Cotações do radar vêm numa única chamada em lote ao Yahoo; o histórico diário (1 ano) é baixado uma vez por ticker e alimenta RSI, variação 30d, `/api/predict` e Monte Carlo.
- Se o Yahoo falhar numa cotação, o brapi.dev entra como fallback (`brapi.ts`) para ações e FIIs e o resultado é cacheado normalmente; histórico, fundamentos, cripto e índice não têm fallback. Fora os tickers de demonstração, o fallback exige `BRAPI_TOKEN`.
- Caches em memória (`cache.ts`) com TTL e deduplicação de cargas simultâneas: cotação (`/api/quote`) 5 min, histórico (`/api/history`) 10 min, cotação ao vivo/snapshot 30 s, barras diárias 15 min, sessões de pesquisa 30 min, `/api/portfolio` 2 min, `/api/analyze` 3 min (por ticker). Isso inclui a chamada ao LLM, que é a parte mais lenta.
- `quant/data.ts` guarda o maior período já baixado por ticker e serve períodos menores como fatias; falhas de download são lembradas por 45 s para não martelar o provedor.
- O backtest memoiza os fatores de preço por (ticker, t) dentro do mesmo painel; não altera resultados nem introduz look-ahead.
- Respostas de `/api/*` saem comprimidas (gzip/deflate). O frontend sai do build com `.br`/`.gz` e é servido sem comprimir em runtime; `/assets/*` tem cache imutável e `index.html` revalida sempre.
