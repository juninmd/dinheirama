import { buildPortfolio } from './index.ts'
import { withPtLabels } from './labels-pt.ts'
import { postTelegram } from './telegram-retry.ts'
import { escapeHtml, escapeHtmlClipped } from './telegram-html.ts'
import { signalLabel } from './signal-label.ts'

// Envia o radar diario do Dinheirama para o Telegram, reusando o motor de /api/portfolio.
// Rodar uma vez: bun run telegram-daily.ts (ou bun run notify).
// O agendamento diario roda in-process no index.ts (servidor 24/7).

const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN
const CHAT_ID = process.env.TELEGRAM_CHAT_ID

export function formatMessage(result: Awaited<ReturnType<typeof buildPortfolio>>): string {
  const date = new Date().toLocaleDateString('pt-BR')
  const ranked = [...result.portfolio].sort((a, b) => b.score - a.score)
  const top = ranked.slice(0, 5).map(withPtLabels)

  const lines = top.map((q) => {
    const price = q.price != null ? q.price.toFixed(2) : 'N/A'
    const chg30 = q.historyChange != null ? `${q.historyChange >= 0 ? '+' : ''}${q.historyChange.toFixed(1)}% 30D` : ''
    const rsi = q.rsi != null ? ` | RSI ${q.rsi.toFixed(0)}` : ''
    return `• <b>${q.ticker}</b> — ${signalLabel(q.action)}, ${q.score}/100 | ${price} (${chg30})${rsi} | risco ${q.risk} | impacto ${q.newsImpact.label}/${q.newsImpact.score}`
  })

  return [
    `<b>📊 Dinheirama — Radar 24h (${date})</b>`,
    '',
    `<b>Ranking por fatores — top 5 de ${result.tickersAnalyzed} ativos analisados:</b>`,
    ...lines,
    '',
    escapeHtmlClipped(result.recommendation, 2500),
    '',
    `<i>Fonte IA: ${result.aiSource}. Projeto pessoal e educacional; não é recomendação de investimento. Valide notícias, papers e risco antes de operar.</i>`,
  ].join('\n')
}

export async function sendTelegram(text: string, chatId: string | number = CHAT_ID!, parseMode: 'HTML' | null = 'HTML'): Promise<void> {
  if (!BOT_TOKEN || !chatId) throw new Error('Faltam TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID')
  const res = await postTelegram(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
    chat_id: chatId,
    text,
    ...(parseMode ? { parse_mode: parseMode } : {}),
    disable_web_page_preview: true,
  })
  if (!res.ok) throw new Error(`Telegram status ${res.status}: ${await res.text()}`)
}

export async function sendDailyPortfolio(): Promise<void> {
  const result = await buildPortfolio()
  await sendTelegram(formatMessage(result))
}

// Execucao manual direta: bun run telegram-daily.ts
if (import.meta.main) {
  await sendDailyPortfolio()
  console.log('[telegram-daily] carteira enviada')
}
