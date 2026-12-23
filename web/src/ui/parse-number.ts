/**
 * Valor digitado em pt-BR: "42,50", "R$ 1.234,56", "R$ 70.000", "42.50" e "70000".
 * Pontos em grupos de 3 são milhar (mesma regra do bot do Telegram em core/alert-input.ts);
 * antes "70.000" virava 70. Devolve null se não for número.
 */
export function parseBrNumber(input: string): number | null {
  let raw = input.trim().replace(/^R\$\s*/i, '')
  if (!raw) return null
  if (raw.includes(',') || /^-?\d{1,3}(\.\d{3})+$/.test(raw)) raw = raw.replace(/\./g, '').replace(',', '.')
  const n = Number(raw)
  return Number.isFinite(n) ? n : null
}
