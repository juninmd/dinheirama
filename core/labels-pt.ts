// Rótulos em português para texto que a pessoa lê (Telegram, explicações, resumos).
// Os códigos em inglês (`low`, `bullish`...) continuam na API; o painel os traduz em web/src/ui/format.ts.

const RISK: Record<string, string> = { low: 'baixo', medium: 'médio', high: 'alto' }
const IMPACT: Record<string, string> = { bullish: 'positivo', bearish: 'negativo', neutral: 'neutro' }

export const riskLabel = (risk: unknown): string => RISK[String(risk)] ?? 'não calculado'
export const impactLabel = (impact: unknown): string => IMPACT[String(impact)] ?? 'não calculado'

/** Cópia do ativo com risco e impacto já em português, pronta para montar texto. Não use em resposta da API. */
export function withPtLabels<T extends { risk?: unknown; newsImpact?: { label?: unknown } }>(asset: T) {
  return {
    ...asset,
    risk: riskLabel(asset.risk),
    newsImpact: { ...asset.newsImpact, label: impactLabel(asset.newsImpact?.label) } as Omit<NonNullable<T['newsImpact']>, 'label'> & { label: string },
  }
}
