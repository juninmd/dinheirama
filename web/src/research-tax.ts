// Sub-aba "Imposto": apuração mensal de IR sobre operações (CSV) e calculadora de proventos líquidos.

import { apiJson, type FieldLabels } from './research-api'
import {
  badge,
  errorNotice,
  field,
  fmtBrl,
  fmtNum,
  h,
  isNum,
  notice,
  statCard,
  statGrid,
  tableWrap,
  td,
  th,
} from './research-dom'
import type { TaxBucket, TaxMonth, TaxProventos, TaxReport, TabModule } from './research-types'

const FIELD_LABELS: FieldLabels = {
  trades: 'Operações',
  jcp: 'JCP',
  dividendos: 'Dividendos',
}

const CSV_LABEL: Record<string, string> = {
  swingAcoes: 'Ações (swing)',
  swingEtf: 'ETFs',
  fii: 'FIIs',
  dayTrade: 'Day trade',
}

const EXAMPLE_CSV = [
  '# data;ticker;lado;qtd;preço;taxas;tipo',
  '2024-01-02;PETR4;compra;1000;36,20;4,90;acao',
  '2024-02-15;PETR4;venda;1000;41,80;5,10;acao',
  '2024-03-04;BOVA11;compra;50;118,00;2,00;etf',
  '2024-03-20;BOVA11;venda;50;124,50;2,10;etf',
].join('\n')

function bucketLabel(key: string): string {
  return CSV_LABEL[key] ?? key
}

function bucketsOf(month: TaxMonth): Array<[string, TaxBucket]> {
  return [
    ['swingAcoes', month.swingAcoes],
    ['swingEtf', month.swingEtf],
    ['fii', month.fii],
    ['dayTrade', month.dayTrade],
  ]
}

function monthSummaryTable(months: TaxMonth[]): HTMLElement {
  return tableWrap(
    h(
      'table',
      { class: 'quant-table' },
      h('caption', { class: 'sr-only' }, 'Resumo mensal do IR'),
      h(
        'thead',
        null,
        h(
          'tr',
          null,
          th('Mês', { left: true }),
          th('Vendas'),
          th('Resultado'),
          th('Imposto'),
          th('IRRF retido'),
          th('DARF a pagar')
        )
      ),
      h(
        'tbody',
        null,
        ...months.map(m => {
          const sales = bucketsOf(m).reduce((sum, [, b]) => sum + b.sales, 0)
          const pnl = bucketsOf(m).reduce((sum, [, b]) => sum + b.pnl, 0)
          return h(
            'tr',
            null,
            th(m.month, { scope: 'row', left: true }),
            td(fmtBrl(sales)),
            td(fmtBrl(pnl)),
            td(fmtBrl(m.totalTax)),
            td(fmtBrl(m.irrfWithheld)),
            td(h('strong', null, fmtBrl(m.darfDue)))
          )
        })
      )
    )
  )
}

function bucketDetails(months: TaxMonth[]): HTMLElement {
  const rows: HTMLElement[] = []
  for (const month of months) {
    for (const [key, bucket] of bucketsOf(month)) {
      const active = bucket.sales > 0 || bucket.pnl !== 0 || bucket.tax > 0 || bucket.lossCarryAfter > 0
      if (!active) continue
      rows.push(
        h(
          'tr',
          null,
          th(month.month, { scope: 'row', left: true }),
          td(bucketLabel(key), 't-left'),
          td(fmtBrl(bucket.sales)),
          td(fmtBrl(bucket.pnl)),
          td(isNum(bucket.exemptGain) && bucket.exemptGain > 0 ? badge('ok', `isento ${fmtBrl(bucket.exemptGain)}`) : '—', 't-left'),
          td(fmtBrl(bucket.taxable)),
          td(fmtBrl(bucket.tax)),
          td(fmtBrl(bucket.lossCarryAfter))
        )
      )
    }
  }
  if (rows.length === 0) return h('div')
  return h(
    'details',
    { class: 'quant-details' },
    h('summary', null, 'Detalhe por cesta (ações, ETFs, FIIs e day trade)'),
    tableWrap(
      h(
        'table',
        { class: 'quant-table' },
        h('caption', { class: 'sr-only' }, 'Detalhe por cesta de compensação'),
        h(
          'thead',
          null,
          h('tr', null, th('Mês', { left: true }), th('Cesta', { left: true }), th('Vendas'), th('Resultado'), th('Isento', { left: true }), th('Base tributável'), th('Imposto'), th('Prejuízo acum.'))
        ),
        h('tbody', null, ...rows)
      )
    )
  )
}

function positionsTable(report: TaxReport): HTMLElement | null {
  const positions = Array.isArray(report.positions) ? report.positions.filter(p => p.qty > 0) : []
  if (positions.length === 0) return null
  return h(
    'div',
    null,
    h('h4', { class: 'quant-subtitle' }, `Posições abertas ao fim do período (${positions.length})`),
    tableWrap(
      h(
        'table',
        { class: 'quant-table' },
        h('caption', { class: 'sr-only' }, 'Posições abertas'),
        h('thead', null, h('tr', null, th('Ativo', { left: true }), th('Quantidade'), th('Custo médio'))),
        h(
          'tbody',
          null,
          ...positions.map(p => h('tr', null, th(p.ticker, { scope: 'row', left: true }), td(fmtNum(p.qty, 0)), td(fmtBrl(p.avgCost))))
        )
      )
    )
  )
}

function renderTaxReport(report: TaxReport): HTMLElement {
  const box = h('div', { class: 'quant-out' })
  const allMonths = Array.isArray(report.months) ? report.months : []
  const months = allMonths.filter(m => bucketsOf(m).some(([, b]) => b.sales > 0 || b.pnl !== 0 || b.tax > 0 || b.lossCarryAfter > 0) || m.irrfWithheld > 0 || m.darfDue > 0)
  const totalDarf = allMonths.reduce((sum, m) => sum + m.darfDue, 0)
  const totalIrrf = allMonths.reduce((sum, m) => sum + m.irrfWithheld, 0)

  box.appendChild(h('h4', { class: 'quant-subtitle' }, 'Apuração do IR'))
  box.appendChild(
    statGrid(
      statCard('Imposto total', fmtBrl(report.totalTax), 'soma do imposto devido no período'),
      statCard('DARF total', fmtBrl(totalDarf), 'após IRRF retido e piso de R$ 10'),
      statCard('IRRF retido', fmtBrl(totalIrrf), 'crédito abatido do imposto'),
      statCard('Meses apurados', String(months.length)),
      statCard('Posições abertas', String(report.positions?.length ?? 0))
    )
  )

  if (Array.isArray(report.warnings) && report.warnings.length > 0) {
    box.appendChild(notice('warn', 'Avisos da apuração', report.warnings))
  }
  if (months.length > 0) {
    box.appendChild(h('h4', { class: 'quant-subtitle' }, 'Resumo mensal'))
    box.appendChild(monthSummaryTable(months))
    box.appendChild(bucketDetails(months))
  }
  const positions = positionsTable(report)
  if (positions) box.appendChild(positions)
  if (report.disclaimer) {
    box.appendChild(notice('info', 'Calculadora educacional', [report.disclaimer, 'Regras simplificadas: confirme limites, alíquotas e prazos com a Receita Federal ou um contador.']))
  }
  return box
}

function renderProventos(data: TaxProventos): HTMLElement {
  const item = (label: string, value: TaxProventos['jcp'], hint: string): HTMLElement => {
    const box = h('div', { class: 'quant-out' })
    box.appendChild(
      statGrid(
        statCard(`${label} bruto`, fmtBrl(value.gross)),
        statCard(`${label} retido`, fmtBrl(value.withheld)),
        statCard(`${label} líquido`, fmtBrl(value.net), hint)
      )
    )
    box.appendChild(h('p', { class: 'quant-hint' }, value.note))
    return box
  }
  return h('div', { class: 'quant-out' }, item('JCP', data.jcp, '15% retido na fonte'), item('Dividendos', data.dividendos, 'uma mesma fonte no mês'))
}

export function createTaxTab(): TabModule {
  let loaded = false
  let busy = false
  let form!: HTMLFormElement
  let provForm!: HTMLFormElement
  let status!: HTMLElement
  let result!: HTMLElement
  let provStatus!: HTMLElement
  let provResult!: HTMLElement
  let taxBtn!: HTMLButtonElement
  let provBtn!: HTMLButtonElement

  const control = <T extends HTMLElement>(id: string): T => form.querySelector<T>(`#${id}`) as T

  async function calculateTax(): Promise<void> {
    if (busy) return
    const text = control<HTMLTextAreaElement>('q-tax-csv').value.trim()
    if (!text) {
      status.replaceChildren(notice('warn', 'Informe as operações', 'Cole ao menos uma linha no formato data;ticker;lado;qtd;preço.'))
      return
    }
    busy = true
    taxBtn.disabled = true
    status.replaceChildren()
    try {
      const report = await apiJson<TaxReport>(
        '/api/tax/report/csv',
        { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: text },
        { timeoutMs: 30_000, labels: FIELD_LABELS }
      )
      result.replaceChildren(renderTaxReport(report))
    } catch (error) {
      result.replaceChildren()
      status.replaceChildren(errorNotice(error))
    } finally {
      busy = false
      taxBtn.disabled = false
    }
  }

  async function calculateProventos(): Promise<void> {
    const jcp = (provForm.querySelector('#q-tax-jcp') as HTMLInputElement).value.trim()
    const div = (provForm.querySelector('#q-tax-div') as HTMLInputElement).value.trim()
    const params = new URLSearchParams()
    if (jcp !== '') params.set('jcp', jcp)
    if (div !== '') params.set('dividendos', div)
    provBtn.disabled = true
    provStatus.replaceChildren()
    try {
      const data = await apiJson<TaxProventos>(`/api/tax/proventos?${params.toString()}`, {}, { timeoutMs: 30_000, labels: FIELD_LABELS })
      provResult.replaceChildren(renderProventos(data))
    } catch (error) {
      provResult.replaceChildren()
      provStatus.replaceChildren(errorNotice(error))
    } finally {
      provBtn.disabled = false
    }
  }

  return {
    mount(panel) {
      const textarea = h('textarea', { rows: 6, spellcheck: false, autocomplete: 'off', placeholder: 'data;ticker;lado;qtd;preço;taxas;tipo' }, EXAMPLE_CSV)
      form = h('form', { class: 'quant-form', 'aria-label': 'Apuração de imposto sobre operações' })
      form.append(
        field(
          'q-tax-csv',
          'Operações (uma por linha)',
          textarea,
          'Separador `;` (ou tab). Campos: data (aaaa-mm-dd); ticker; lado (compra/venda); quantidade; preço; taxas (opcional); tipo (acao, etf ou fii). Aceita decimais com vírgula.'
        ),
        h(
          'div',
          { class: 'quant-actions' },
          (taxBtn = h('button', { type: 'submit', class: 'primary-btn quant-btn' }, 'Apurar IR')),
          h(
            'button',
            {
              type: 'button',
              class: 'quant-btn-secondary',
              onClick: () => {
                textarea.value = EXAMPLE_CSV
                void calculateTax()
              },
            },
            'Usar exemplo'
          )
        )
      )
      form.addEventListener('submit', event => {
        event.preventDefault()
        void calculateTax()
      })

      status = h('div', { class: 'quant-status', role: 'status', 'aria-live': 'polite' })
      result = h('div', { class: 'quant-out', 'aria-live': 'polite' })

      const number = (attrs: Record<string, string | number | boolean>) => h('input', { type: 'number', inputmode: 'decimal', ...attrs })
      provForm = h('form', { class: 'quant-form', 'aria-label': 'Calculadora de proventos líquidos' })
      provForm.append(
        h(
          'div',
          { class: 'quant-form-grid' },
          field('q-tax-jcp', 'JCP recebido (R$)', number({ min: 0, max: 1e12, step: 0.01, value: 1000 })),
          field('q-tax-div', 'Dividendos de uma mesma fonte no mês (R$)', number({ min: 0, max: 1e12, step: 0.01, value: 60000 }), 'Acima do limite mensal configurado há retenção na fonte.')
        ),
        h('div', { class: 'quant-actions' }, (provBtn = h('button', { type: 'submit', class: 'quant-btn-secondary' }, 'Calcular proventos')))
      )
      provForm.addEventListener('submit', event => {
        event.preventDefault()
        void calculateProventos()
      })
      provStatus = h('div', { class: 'quant-status', role: 'status', 'aria-live': 'polite' })
      provResult = h('div', { class: 'quant-out', 'aria-live': 'polite' })

      panel.append(
        h('p', { class: 'quant-lead' }, 'Apure o IR mensal sobre operações de ações, ETFs, FIIs e day trade (isenção de R$ 20 mil em vendas de ações, compensação de prejuízos por cesta, IRRF e DARF mínima) e estime proventos líquidos. Ferramenta educacional, não é orientação fiscal.'),
        form,
        status,
        result,
        h('h4', { class: 'quant-subtitle' }, 'Proventos líquidos'),
        provForm,
        provStatus,
        provResult
      )
    },
    onShow() {
      if (!loaded) {
        loaded = true
        void calculateProventos()
      }
    },
  }
}
