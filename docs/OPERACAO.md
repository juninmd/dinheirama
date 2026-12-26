# Operação

Configuração, processos opcionais e deploy do Dinheirama. Para rodar pela primeira vez, veja o [README](../README.md).

## Variáveis de ambiente

Copie `.env.example` para `core/.env`. Nunca versione o `.env` real; em produção injete os valores via Secrets/ArgoCD.

| Variável | Padrão | Uso |
|---|---|---|
| `LITELLM_BASE_URL` | `http://litellm.ai.svc.cluster.local:4000/v1` | Proxy LiteLLM (API compatível com OpenAI). |
| `LITELLM_API_KEY` | — | Virtual key do LiteLLM. Sem ela, a análise usa fallback local. |
| `LLM_MODEL` | `cloud/auto` | Alias do modelo no LiteLLM. |
| `LLM_MAX_TOKENS` | `2048` | Teto de saída por chamada. |
| `LLM_TIMEOUT_MS` | `60000` | Teto de espera; ao estourar, a chamada é cancelada e entra o texto determinístico. |
| `ADMIN_TOKEN` | vazio | Exigido (Bearer ou `x-admin-token`) em toda escrita da API, exceto `POST /api/analyze`. Vazio: escritas respondem 403. O painel pede o token uma vez e guarda no navegador. |
| `FAST_NEWS_URL` | — | Base URL do fast-news (`/api/rag/search?q=...`). |
| `BRAPI_TOKEN` | - | Token do brapi.dev para o fallback de cotações da B3 quando o Yahoo falha; sem ele, só os tickers de demonstração do provedor respondem. |
| `MARKET_NEWS_FEEDS` | — | Feeds RSS/Atom de mercado, separados por vírgula. |
| `PAPER_FEEDS` | — | Feeds de papers; vazio usa a busca padrão do arXiv. |
| `TELEGRAM_BOT_TOKEN` / `TELEGRAM_CHAT_ID` | — | Habilitam envio diário, alertas e bot. |
| `NOTIFY_UTC_HOUR` | `11` | Hora UTC do envio diário (11 UTC = 08h BRT). |
| `ALERT_CHECK_INTERVAL_MS` | `60000` | Intervalo de verificação dos alertas. |
| `ALERTS_DIR` | `../data` | Diretório de `alerts.json` e `alerts_history.json`. |
| `MC_LOOKBACK_DAYS` | `365` | Janela de histórico do Monte Carlo. |
| `MC_RISK_FREE_RATE` | `0.105` | Taxa livre de risco anual no Sharpe simulado e fallback do CDI. |
| `PORT` | `3000` | Porta da API. |
| `QUANT_DATA_DIR` | `ALERTS_DIR` ou `../data` | Dados persistentes da camada quant: `ips.json`, `journal.json`, `fundamentals_pit.csv`, `universe_history.csv`. |
| `DCF_RISK_FREE` | `0.115` | Taxa livre de risco do DCF. |
| `DCF_EQUITY_RISK_PREMIUM` | `0.055` | Prêmio de risco de mercado do DCF. |
| `ALLOWED_ORIGINS` | — | Origens extras aceitas nas rotas de escrita (separadas por vírgula). |
| `TRAINING_DATA_DIR` | `/data/training` | Dados de treino. |
| `MODEL_DIR` | `/data/models` | Pasta do modelo treinado (`model_metadata.json` e `model_horizon_*d.ts`). |
| `API_BASE` | `http://127.0.0.1:3000` | URL da API usada pelo bot interativo do Telegram. |
| `TRAINING_COLLECT_CMD` | `bun run ./training/collector.ts` | Comando executado por `POST /api/training/collect`. |
| `TRAINING_RETRAIN_CMD` | `python3 ./training/trainer.py` | Comando executado por `POST /api/training/retrain`. |

## Escritas na API

As rotas de escrita (`/api/ips`, `/api/journal`, `/api/fundamentals`, `/api/universe`, `/api/tax`, `/api/alerts` e `/api/training/*`) exigem `ADMIN_TOKEN` em `Authorization: Bearer <token>` ou `x-admin-token`. A exceção é `POST /api/analyze`, que só lê e tem cache.

- Sem `ADMIN_TOKEN` configurado respondem 403; com token inválido, 401.
- Requisições de outra origem são rejeitadas e o tamanho do corpo é limitado.
- Ao expor o serviço na internet, use HTTPS/proxy e mantenha o token apenas no navegador do operador.

## Bot do Telegram

O bot interativo não sobe junto com a API. Com o backend rodando, inicie-o à parte:

```bash
cd core
TELEGRAM_BOT_TOKEN=... TELEGRAM_CHAT_ID=... bun telegram-bot.ts
```

Ele consulta a API em `API_BASE` (padrão `http://127.0.0.1:3000`). Com `TELEGRAM_CHAT_ID` definido, só responde a esse chat; sem ele, responde a qualquer chat.

## Imagem de produção

```bash
docker build -t dinheirama .
docker run --rm -p 3000:3000 --env-file .env dinheirama
```

A imagem final serve o dashboard compilado e a API na mesma porta (`3000`). Para o job de treino existe um estágio com Python/XGBoost:

```bash
docker build --target trainer -t dinheirama-trainer .
```

## CI

Os testes usam dados sintéticos (`core/quant/test-helpers.ts`); os números reais devem ser conferidos rodando `/api/backtest` com acesso ao Yahoo/BCB. O CI em `.github/workflows` roda testes do core e build do web em push/pull request (`validate.yml`), a validação central de PR (`central-validate.yml`), scan de segredos no histórico com [gitleaks](https://gitleaks.io/) e TruffleHog (`security.yml`), SAST de filesystem (`sast.yml`) e varredura de segredos em issues, PRs e comentários (`comments-scan.yml`). Todos os workflows usam os reusable workflows de `juninmd/base-actions@main` com `permissions` mínimas, `concurrency` nos fluxos de PR e actions de terceiros fixadas por SHA de commit. A evidência visual do endurecimento de CI está em [`docs/evidence/base-actions-guardrails.png`](evidence/base-actions-guardrails.png).

## Deploy

Imagens Docker são publicadas no GHCR pelos workflows e implantadas em K3s via GitOps com ArgoCD:

- **Validate** — testes do core e build do web.
- **Central Validate** — validação central de PR via `reusable-validate`.
- **Security Scan** — gitleaks/TruffleHog no histórico.
- **SAST** — TruffleHog, Trivy, Semgrep e zizmor no filesystem.
- **Comments Scan** — segredos em issues, PRs, reviews e comentários.
- **Deploy** — build/push da aplicação e do trainer.

Instância de referência: <https://dinheirama.antonio-code.duckdns.org>.
