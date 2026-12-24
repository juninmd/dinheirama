// Número digitado em pt-BR (vírgula decimal, ponto de milhar) ou com ponto decimal.
// Devolve null para texto vazio, malformado ou não finito.

export function parseBrNumber(raw: string): number | null {
  let value = raw.trim()
  if (!value) return null
  if (!/^-?\d[\d.,]*$/.test(value)) return null
  if (value.includes(',')) {
    // pt-BR: ponto separa milhar, vírgula separa decimais
    if (!/^-?\d{1,3}(\.\d{3})*(,\d+)?$|^-?\d+(,\d+)?$/.test(value)) return null
    value = value.replace(/\./g, '').replace(',', '.')
  } else if (/^-?\d{1,3}(\.\d{3})+$/.test(value)) {
    value = value.replace(/\./g, '')
  }
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}
