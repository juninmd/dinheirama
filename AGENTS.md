# AGENTS.md

Guide for agents and people who change this repository.

## Rule zero

This is a personal, educational quantitative research project for B3 stocks. **Nothing here is investment advice.** Keep this notice in the README, in the UI (fixed on every screen), in Telegram messages, and in any AI-generated text. Never write copy that promises returns, says "buy" or "sell", or treats a score as a forecast.

## Map

| Path | What lives there |
|---|---|
| `core/index.ts` | Hono API: radar, analysis, Monte Carlo, alerts, news, scheduler. Exports the server for Bun |
| `core/quant/routes.ts`, `service.ts` | Quant routes (factors, backtest, portfolio, IPS, journal, tax, position) and their orchestration |
| `core/quant/data.ts` | `MarketData` interface over Yahoo and BCB, with cache. Tests inject synthetic data here |
| `core/quant/factors.ts` | Factors and score, shared by the backtest and the live radar |
| `core/quant/llm-guard.ts` | Drops AI text with invented numbers or promises |
| `core/admin-guard.ts` | `ADMIN_TOKEN` check for every write except `POST /api/analyze` |
| `core/alerts-manager.ts` | Alerts in `ALERTS_DIR/alerts.json`, checked every minute |
| `core/telegram-*.ts` | Daily summary (runs inside the API) and interactive bot (separate process) |
| `core/training/` | Optional Python + XGBoost model. `splits.py` is the time split with purging |
| `web/src/main.ts` | Shell: menu, top bar, hash routing. One file per screen in `views/` |
| `web/src/research-*.ts` | Quant research tabs. `research-dom.ts` has `h()` and the number formatters |
| `web/src/styles/theme.css` | Design tokens, light and dark |
| `docs/` | `METODOLOGIA.md` (formulas and limits), `OPERACAO.md` (env, bot, Docker, deploy) |

## Commands

```bash
cd core && bun install && bun test                    # offline, about 6 s
cd core && bun run demo                               # whole API on :3000 with synthetic data, no network
cd core && bun run start                              # real data: needs Yahoo Finance and BCB
cd core/training && python3 -m unittest test_splits
cd web && bun install && bun test && bun run build    # the build includes the typecheck
cd web && bun run dev                                 # :5173, proxies /api to :3000
```

Run the tests of every package you touched before you commit. There is no linter.

## Gotchas

- `core` has no typecheck script and `tsc` reports errors there today. `bun test` does not check types, so read the types you change
- The API serves `core/public` (the built `web/dist`) only in the Docker image. In development the panel comes from Vite
- In Hono, middleware covers only the routes registered after it. The guards in `index.ts` must stay above `registerQuantRoutes`
- `buy`, `hold` and `sell` are API codes and are stored in alerts. Translate them only where text is shown
- Without `ADMIN_TOKEN`, every write answers 403. Set one to try alerts, IPS or the journal locally
- Take screenshots with `bun run demo`, never with real quotes

## Quant layer rules

- No look-ahead: a signal is computed at `t` and executed at `t+1`
- Fundamentals are point-in-time in backtests (`availableAt <= data`)
- Factor weights are not fitted to the past
- Missing data never becomes zero. It lowers coverage or returns 503
- Every result shows costs, IR and caveats
- `quant/factors.ts` is shared by the backtest and the live score. Do not duplicate its logic
- A change to a strategy or factor needs a test that proves no look-ahead (model: `quant/backtest.test.ts`)
- The AI only explains numbers that were already computed. `quant/llm-guard.ts` drops any reply that has an invented number or a promise

## Frontend rules

- **CSS:** Tailwind v4. Layout and spacing are utilities in the markup. Only repeated patterns become classes in `styles/components.css`
- **Tokens:** colors, radii and shadows come from the theme (`bg-surface`, `text-fg-2`, `border-line`). No loose hex values
- **Dynamic classes:** Tailwind only generates classes written out in full. Never build them from a template (`` `text-${tone}` ``). Use the `TEXT_TONE` and `BG_TONE` maps in `ui/format.ts`
- **Safe DOM:** API data enters through `h()` or `textContent`, never `innerHTML`
- **Color is never the only signal:** pair it with an icon, a sign (+/−) or text
- **Accessibility:** visible focus, keyboard navigation, minimum contrast 4.5:1, `prefers-reduced-motion` respected
- **Routes:** every screen has its own shareable hash URL (for example `#/analisar/PETR4.SA`)
- **Mobile first:** bottom bar up to 720px, icon rail up to 1100px, full menu above that
- **Type scale:** use the `text-2xs`…`text-lg` tokens from `styles/theme.css`, not arbitrary `text-[…rem]` sizes. Running text is 13px (`text-xs`) or larger; `text-2xs` (12px) is only for axis ticks, shortcuts and the bottom bar. No letter-spaced all-caps labels
- **Touch targets:** interactive controls reach 44px at `max-phone` (buttons, chips, segmented controls, icon buttons)
- **Code splitting:** `main.ts` loads every screen except Início and the quant shell on demand (`LOADERS`). Keep heavy, screen-specific code out of the shared modules so it stays in its screen's chunk

## Operations

- Infrastructure is declarative and GitOps with ArgoCD. Do not apply changes to the cluster by hand
- Do not commit `.env`. `.env.example` is the configuration contract. In production, inject secrets through Kubernetes Secrets or ArgoCD
- Do not leave marker or automation leftovers in the root (for example `.jules-verified*`)
- Conventional Commits (`fix(web): ...`), one change per commit. Update the docs in the same change: README, `docs/METODOLOGIA.md` for formulas, `docs/OPERACAO.md` for configuration

<!-- base-actions-main-policy -->
## GitHub Actions — padrão obrigatório (@main)

- Referencie as actions internas sempre pelo branch, nunca por SHA:
  - `uses: juninmd/base-actions/<action>@main`
  - `uses: juninmd/base-actions/.github/workflows/<arquivo>.yml@main`
- Não fixe `@<sha>` em `juninmd/base-actions`: a atualização é centralizada no
  `main` e passa a valer no próximo run.
- PRs cujos checks não iniciam por billing/spending limit são mesclados pelo bot central
  `juninmd/base-actions/.github/workflows/auto-merge-billing-blocked.yml`.
  Para impedir o merge automático de um PR, aplique a label `do-not-merge`.