import { z } from 'zod'

const TICKER = /^[A-Z0-9]{4,6}\.[A-Z]{2}$/

const base = z.object({ ticker: z.string().trim().toUpperCase().regex(TICKER, 'Invalid B3 ticker format (ex: PETR4.SA)') })

const numeric = z.preprocess(v => (typeof v === 'string' && v.trim() !== '' ? Number(v) : v), z.number().finite())

const schema = z.discriminatedUnion('type', [
  base.extend({ type: z.literal('price'), condition: z.enum(['above', 'below']), value: numeric.pipe(z.number().positive()) }),
  base.extend({ type: z.literal('rsi'), condition: z.enum(['above', 'below']), value: numeric.pipe(z.number().min(0).max(100)) }),
  base.extend({
    type: z.literal('ml_signal'),
    condition: z.literal('action_equals'),
    value: z.string().trim().toLowerCase().pipe(z.enum(['buy', 'hold', 'sell'])),
  }),
])

export type AlertInput = z.infer<typeof schema>

/** Valida o corpo de POST /api/alerts: um alerta malformado nunca dispara e fica na lista para sempre. */
export function parseAlertInput(body: unknown): { ok: true; value: AlertInput } | { ok: false; error: string } {
  const parsed = schema.safeParse(body)
  if (parsed.success) return { ok: true, value: parsed.data }
  const issue = parsed.error.issues[0]
  return { ok: false, error: `${issue?.path.join('.') || 'body'}: ${issue?.message ?? 'invalid'}` }
}

/**
 * Valor digitado em pt-BR: "42,50", "R$ 1.234,56", "R$ 70.000", "42.50" e "70000". null se não for número.
 * Mesma regra do formulário do web (views/alerts.ts); parseFloat("42,50") dava 42.
 */
// Formatos aceitos: inteiro, decimal com vírgula ou ponto, milhar com ponto
// em grupos de 3 (com decimal opcional). Sem essa trava, Number() aceitava
// "1e3" (1000), "0x10" (16) e a remoção dos pontos transformava o erro de
// digitação "1.234,56.78" em 1234.5678 — um limiar de alerta errado em silêncio.
const BR_NUMBER = /^[+-]?(\d{1,3}(\.\d{3})+(,\d*)?|\d+(,\d*)?|,\d+|\d+\.\d+|\.\d+)$/

export function parseBrNumber(input: string): number | null {
  let raw = input.trim().replace(/^R\$\s*/i, '')
  if (!BR_NUMBER.test(raw)) return null
  // "70.000" e "1.234.567": pontos em grupos de 3 são milhar (como em core/quant/llm-guard.ts).
  if (raw.includes(',') || /^[+-]?[1-9]\d{0,2}(\.\d{3})+$/.test(raw)) raw = raw.replace(/\./g, '').replace(',', '.')
  const n = Number(raw)
  return Number.isFinite(n) ? n : null
}

/** Tipo do /alerta sem depender de acento: "preço", "preco" e "price" são o mesmo. */
export function alertTypeFrom(raw: string): 'price' | 'rsi' | 'ml_signal' | null {
  const t = raw.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim()
  if (t === 'preco' || t === 'price') return 'price'
  if (t === 'rsi') return 'rsi'
  if (t === 'sinal' || t === 'signal' || t === 'ml_signal') return 'ml_signal'
  return null
}
