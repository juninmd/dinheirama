// Leitura de operações em texto (CSV) para a calculadora de IR.
// Formato: data;ticker;lado;quantidade;preço[;taxas][;tipo]
// Aceita `;`, tab ou `,` como separador, números em pt-BR (38,50) ou com ponto (38.50),
// e sinônimos de lado (buy/compra/c, sell/venda/v) e tipo (acao/etf/fii).

import type { AssetKind, Trade } from './tax.ts'

export interface ParsedTrades {
  trades: Trade[]
  errors: string[]
}

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/
const TICKER_RE = /^[A-Z0-9]{2,12}$/
const MAX_TRADES = 20_000

function isValidDate(value: string): boolean {
  const match = DATE_RE.exec(value)
  if (!match) return false
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const date = new Date(Date.UTC(year, month - 1, day))
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
}

/** Converte número digitado em pt-BR ou com ponto decimal; devolve null se inválido. */
function parseNumber(raw: string): number | null {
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

function parseSide(raw: string): Trade['side'] | null {
  const side = raw.trim().toLowerCase()
  if (side === 'buy' || side === 'compra' || side === 'c') return 'buy'
  if (side === 'sell' || side === 'venda' || side === 'v') return 'sell'
  return null
}

function parseKind(raw: string): AssetKind | null {
  const kind = raw.trim().toLowerCase()
  if (kind === 'acao' || kind === 'ação' || kind === 'acoes' || kind === 'ações' || kind === 'stock') return 'acao'
  if (kind === 'etf') return 'etf'
  if (kind === 'fii') return 'fii'
  return null
}

function splitLine(line: string): string[] {
  if (line.includes(';')) return line.split(';')
  if (line.includes('\t')) return line.split('\t')
  return line.split(',')
}

export function parseTradesCsv(text: string): ParsedTrades {
  const trades: Trade[] = []
  const errors: string[] = []
  const lines = String(text ?? '').split(/\r?\n/)
  let firstEntry = true

  for (let index = 0; index < lines.length; index++) {
    const rawLine = lines[index]!.trim()
    if (!rawLine || rawLine.startsWith('#')) continue
    const lineNo = index + 1
    const fields = splitLine(rawLine).map(field => field.trim())

    if (firstEntry && /^(data|date)$/i.test(fields[0] ?? '') && /ticker|ativo/i.test(fields[1] ?? '')) {
      firstEntry = false
      continue
    }
    firstEntry = false
    if (fields.length < 5) {
      errors.push(`Linha ${lineNo}: são necessários ao menos 5 campos (data;ticker;lado;qtd;preço).`)
      continue
    }
    if (fields.length > 7) {
      errors.push(`Linha ${lineNo}: campos demais (máximo 7: data;ticker;lado;qtd;preço;taxas;tipo).`)
      continue
    }
    if (trades.length >= MAX_TRADES) {
      errors.push(`Linha ${lineNo}: limite de ${MAX_TRADES} operações por envio.`)
      break
    }

    const [dateField, tickerField, sideField, qtyField, priceField, feesField, kindField] = fields
    const date = dateField ?? ''
    const ticker = (tickerField ?? '').toUpperCase()
    const side = parseSide(sideField ?? '')
    const qty = parseNumber(qtyField ?? '')
    const price = parseNumber(priceField ?? '')
    const fees = feesField ? parseNumber(feesField) : 0
    const kind = kindField ? parseKind(kindField) : 'acao'

    const issues: string[] = []
    if (!isValidDate(date)) issues.push('data inválida (use aaaa-mm-dd)')
    if (!TICKER_RE.test(ticker)) issues.push('ticker inválido (2 a 12 letras/números)')
    if (!side) issues.push('lado inválido (use buy/compra ou sell/venda)')
    if (qty === null || qty <= 0) issues.push('quantidade deve ser um número positivo')
    if (price === null || price <= 0) issues.push('preço deve ser um número positivo')
    if (fees === null || fees < 0) issues.push('taxas devem ser zero ou positivas')
    if (!kind) issues.push('tipo inválido (use acao, etf ou fii)')

    if (issues.length > 0) {
      errors.push(`Linha ${lineNo}: ${issues.join('; ')}.`)
      continue
    }

    const trade: Trade = {
      date,
      ticker,
      side: side!,
      qty: qty!,
      price: price!,
      fees: fees!,
      kind: kind!,
    }
    trades.push(trade)
  }

  return { trades, errors }
}
