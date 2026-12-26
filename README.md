<div align="center">

<img src=".github/assets/icon.svg" alt="" width="88" height="88" />

# Dinheirama

**Bancada pessoal de pesquisa quantitativa para ações da B3.**<br/>
Fatores, backtest com custos e IR, carteira robusta a risco, Monte Carlo e diário de decisões calibrado, num painel só.

[![Validate](https://img.shields.io/github/actions/workflow/status/juninmd/dinheirama/validate.yml?branch=master&style=flat-square&label=validate)](https://github.com/juninmd/dinheirama/actions/workflows/validate.yml)
[![Security Scan](https://img.shields.io/github/actions/workflow/status/juninmd/dinheirama/security.yml?branch=master&style=flat-square&label=security)](https://github.com/juninmd/dinheirama/actions/workflows/security.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue?style=flat-square)](LICENSE)
[![Bun](https://img.shields.io/badge/runtime-Bun-000?style=flat-square&logo=bun)](https://bun.sh/)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/screenshots/home-dark.png" />
  <img src=".github/assets/screenshots/home-light.png" alt="Radar B3 com 29 ações ordenadas por score, com leitura do modelo, RSI e risco de cada uma" width="860" />
</picture>

<sub>Todas as telas deste README usam dados sintéticos do modo de demonstração. Nenhum número é cotação real.</sub>

</div>

> **Aviso importante**
> Projeto pessoal, feito para estudo. **Nada aqui é recomendação de investimento, de compra, de venda ou de alocação de patrimônio.** Sinais, rankings, carteiras e textos (inclusive os gerados por IA) vêm de modelos simplificados, com dados de terceiros que podem conter erros, e não consideram a sua situação pessoal. Desempenho passado, simulado ou em backtest não garante resultado futuro, e investir em ações pode causar perda de capital. O autor não é analista de valores mobiliários registrado na CVM.

## Telas

<table>
<tr>
<td width="50%"><img src=".github/assets/screenshots/backtest.png" alt="Curva de patrimônio do backtest multifator contra Ibovespa e CDI" /><br/><b>Backtest</b>: curva líquida contra Ibovespa e CDI, com análise de drawdowns.</td>
<td width="50%"><img src=".github/assets/screenshots/fatores.png" alt="Tabela de fatores com valor, qualidade, momentum, baixa volatilidade, Graham e Piotroski" /><br/><b>Fatores</b>: valor, qualidade, momentum e baixa volatilidade por ação.</td>
</tr>
<tr>
<td><img src=".github/assets/screenshots/carteira.png" alt="Peso de cada ação ao lado da contribuição ao risco" /><br/><b>Carteira robusta</b>: quanto cada ação pesa e quanto risco ela traz.</td>
<td><img src=".github/assets/screenshots/monte-carlo.png" alt="Carteiras candidatas do Monte Carlo com VaR, CVaR e faixa de resultados" /><br/><b>Monte Carlo</b>: faixa de resultados, VaR, CVaR e drawdown.</td>
</tr>
<tr>
<td><img src=".github/assets/screenshots/posicao.png" alt="Calculadora de posição com ações, risco no stop e relação risco/retorno" /><br/><b>Posição</b>: tamanho calculado pelo risco do stop.</td>
<td><img src=".github/assets/screenshots/noticias.png" alt="Notícias de exemplo com impacto positivo, negativo e neutro" /><br/><b>Notícias e papers</b>: impacto estimado de cada item.</td>
</tr>
</table>

<details>
<summary>No celular</summary>

| Início | Analisar ativo | Backtest |
|---|---|---|
| <img src=".github/assets/screenshots/cel-home.png" alt="Tela inicial no celular" width="260" /> | <img src=".github/assets/screenshots/cel-analisar.png" alt="Análise de um ativo no celular, com score e risco" width="260" /> | <img src=".github/assets/screenshots/cel-backtest.png" alt="Curva de patrimônio no celular" width="260" /> |

</details>

`Ctrl/⌘ K` ou `/` abre a busca rápida: digite um ticker (`petr4` vira `PETR4.SA`) ou o nome de uma ferramenta. Toda tela tem URL própria, como `#/analisar/PETR4.SA` e `#/quant/backtest`.

## Por que existe

O Dinheirama acompanha um universo fixo de ações líquidas da B3 e organiza a pesquisa em torno de ideias consolidadas da literatura, sempre com validação estatística explícita. O objetivo é **entender e testar hipóteses**, não prever o mercado nem executar ordens.

- **Mostra o custo da ideia.** Todo backtest aparece bruto e líquido, com corretagem, impacto e IR, contra Ibovespa e CDI.
- **Desconfia de si mesmo.** Walk-forward, PBO e Sharpe deflacionado ficam ao lado do resultado bonito.
- **Não inventa número.** Dado ausente reduz a cobertura ou responde 503; a IA só explica o que já foi calculado.

| Ideia (fonte) | Código |
|---|---|
| Margem de segurança, número de Graham, F-Score de Piotroski | `quant/fundamentals.ts`, `quant/valuation.ts` |
| Valor, qualidade, momentum 12-1 e baixa volatilidade; Fórmula Mágica | `quant/factors.ts` |
| DCF com cenários e sensibilidade | `quant/valuation.ts` |
| HRP, risk parity, Black-Litterman, covariância com encolhimento, Kelly fracionado | `quant/portfolio.ts`, `monte-carlo.ts` |
| Backtest sem look-ahead, walk-forward, PBO, Sharpe probabilístico e deflacionado | `quant/backtest.ts`, `quant/validation.ts`, `quant/metrics.ts` |
| Custos, impacto de mercado e IR (swing, day trade, ETF, FII, JCP) | `quant/costs.ts`, `quant/tax.ts` |
| Fundamentos ponto-no-tempo da CVM e universo histórico | `quant/cvm.ts`, `quant/universe.ts` |
| Estresse histórico e cauda gorda | `quant/stress.ts` |
| Perfil do investidor (IPS) e diário de decisões com Brier score | `quant/ips.ts`, `quant/journal.ts` |
| Dimensionamento de posição pelo risco do stop (position sizing) | `quant/position.ts` |
| Rebalanceamento da carteira com aporte, com ou sem vendas | `quant/rebalance.ts` |
| IA que só explica números calculados | `quant/llm-guard.ts` |

Metodologia, premissas e limitações: [`docs/METODOLOGIA.md`](docs/METODOLOGIA.md).

## Funcionalidades

- **Radar B3** — ranking multifator com score, risco, RSI e impacto de notícias/papers.
- **Pesquisa quant** — fatores, backtest com custos e IR, construção de carteira (HRP, ERC, mínima variância, Black-Litterman), estresse e valuation.
- **Monte Carlo** — simulação por ativo e por carteira, com VaR/CVaR, drawdown, Sharpe e Kelly fracionado.
- **IPS, posição e diário** — perfil do investidor com restrições derivadas, dimensionamento de posição pelo risco do stop (com teto por ativo e relação risco/retorno) e registro de previsões com calibração (Brier score).
- **Alertas e Telegram** — alertas de preço, RSI ou sinal de ML, notificação diária e bot interativo.
- **Treino de decisão** — cenários para ler como favorável, neutro ou desfavorável, com contexto e a leitura do modelo.
- **IA com guarda de fatos** — o LLM só explica números já calculados; respostas com números inventados ou promessas são descartadas.
- **Dashboard** — Vite + Tailwind, tema claro/escuro, busca rápida (`Ctrl/⌘ K`) e URL própria por tela.

## Rodando localmente

Precisa só do [Bun](https://bun.sh/docs/installation) 1.4+.

```bash
git clone https://github.com/juninmd/dinheirama.git
cd dinheirama

# terminal 1: API em http://localhost:3000
cd core
bun install
bun run start      # dados do Yahoo Finance e do BCB
# ou: bun run demo # dados sintéticos, sem rede e sem credencial

# terminal 2, a partir da raiz: painel em http://localhost:5173
cd web
bun install
bun run dev
```

O `.env` é opcional: sem ele, IA, Telegram e fast-news ficam desativados e o resto funciona. `GET /api/integrations/status` mostra o que falta, sem expor segredos.

Para usar a API direto:

```bash
curl "http://localhost:3000/api/backtest?years=8&topN=8&costs=1&tax=1"
curl "http://localhost:3000/api/montecarlo/PETR4.SA?days=21&sims=5000&engine=bootstrap"
curl -X POST http://localhost:3000/api/analyze -H "Content-Type: application/json" -d '{"ticker":"PETR4.SA"}'
```

## Como funciona

```mermaid
flowchart LR
  yahoo[Yahoo Finance] --> data[quant/data.ts]
  bcb[BCB: CDI] --> data
  brapi[brapi.dev: cotação reserva] --> index
  cvm[CVM: balanços por data] --> pit[quant/cvm.ts]
  data --> factors[quant/factors.ts]
  data --> portfolio[quant/portfolio.ts]
  pit --> backtest
  factors --> backtest[quant/backtest.ts]
  backtest --> check[quant/validation.ts<br/>walk-forward, PBO, Sharpe deflacionado]
  factors --> index[index.ts: API Hono]
  portfolio --> index
  check --> index
  index --> guard[quant/llm-guard.ts]
  llm[LiteLLM, opcional] --> guard
  guard -->|só números já calculados| painel[Painel web]
  index --> painel
  index --> telegram[Telegram: radar diário e alertas]
```

A mesma `quant/factors.ts` alimenta o backtest e o score ao vivo. O sinal é calculado no pregão `t` e executado em `t+1`, então o teste não enxerga o futuro.

| Pasta | Tecnologia |
|---|---|
| `core/` | Bun, Hono e TypeScript. Modelo de ML opcional em Python com XGBoost (`core/training/`) |
| `web/` | Vite, TypeScript sem framework e Tailwind CSS v4 |

## Desenvolvimento

```bash
cd core && bun test                                   # testes offline com dados sintéticos
cd core/training && python3 -m unittest test_splits   # divisão temporal com purga
cd web && bun test                                    # testes do painel
cd web && bun run build                               # typecheck e build do painel
```

Quer contribuir? As regras do código, inclusive a de não olhar o futuro no backtest, estão em [`AGENTS.md`](AGENTS.md). Commits seguem o padrão convencional (`feat(quant): ...`).

## Documentação

| Documento | O que tem |
|---|---|
| [Metodologia](docs/METODOLOGIA.md) | Fórmulas, premissas, limites e referências |
| [Operação](docs/OPERACAO.md) | Variáveis de ambiente, bot do Telegram, Docker, CI e deploy |
| [API e backend](core/README.md) | Todas as rotas, autenticação e cache |

## Limitações conhecidas

Leia antes de confiar em qualquer número.

- **Viés de sobrevivência:** o universo padrão é a lista atual de ações. Empresas que saíram do mercado não entram no backtest, o que tende a embelezar resultados. Mitigue enviando o pertencimento histórico em `PUT /api/universe/history`.
- **Fundamentos do Yahoo são um retrato do presente**, não ponto-no-tempo. Por isso o backtest padrão testa só fatores de preço. Para valor/qualidade sem look-ahead, sincronize a CVM (`POST /api/fundamentals/cvm/sync`, formato ainda não validado contra download real) ou envie CSV com `availableAt`.
- **Dados de terceiros** podem estar errados, atrasados ou indisponíveis. A API responde 503 em vez de inventar números.
- **O fallback de cotações (brapi) é parcial.** Ele cobre só o preço atual de ações e FIIs quando o Yahoo falha; histórico, fundamentos, cripto e índice continuam sem alternativa, e sem `BRAPI_TOKEN` só os tickers de demonstração do provedor respondem.
- **Backtest vale para os dados e parâmetros testados.** Sharpe deflacionado e PBO ajudam, mas não eliminam o ajuste ao passado.
- **IR e custos são modelos simplificados.** Confirme regras fiscais com um contador.
- **Escritas protegidas por `ADMIN_TOKEN`.** Sem o token configurado no servidor, as escritas respondem 403; o token fica no navegador do operador. Ainda assim, use HTTPS/proxy reverso ao expor o serviço na internet.
- **DCF é muito sensível às premissas.** Use o intervalo de cenários, não um valor único.
- **O score é um ranking relativo** dentro do universo. Quintil superior não significa "vai subir".

## Segurança

- Segredos nunca entram no repositório: `.env` está no `.gitignore` e o histórico é verificado com gitleaks no CI.
- `/api/integrations/status` reporta apenas presença/ausência de configuração, nunca valores.
- Com `TELEGRAM_CHAT_ID` definido, o bot do Telegram só responde a esse chat; sem ele, responde a qualquer chat (evite expor o bot sem restringir o chat).
- Alertas, IPS, diário e dados quant ficam em arquivos locais (`ALERTS_DIR`/`QUANT_DATA_DIR`); IPS, diário e CSVs usam gravação atômica.
- Para reportar uma vulnerabilidade, fale com o mantenedor pelo perfil do GitHub — evite publicar detalhes sensíveis.

## Licença

MIT. Veja [LICENSE](LICENSE). Ferramenta educacional e pessoal: a decisão final é sua e precisa considerar carteira, liquidez, imposto, horizonte e risco pessoal.
