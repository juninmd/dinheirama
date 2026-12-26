/**
 * Valor digitado em pt-BR: "42,50", "R$ 1.234,56", "R$ 70.000", "42.50" e "70000".
 * Pontos em grupos de 3 são milhar (mesma regra do bot do Telegram, PR #188, que leva esta função para core/alert-input.ts);
 * antes "70.000" virava 70. Devolve null se não for número.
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
