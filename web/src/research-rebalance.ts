// Sub-aba "Rebalancear": quanto comprar ou vender de cada ativo para voltar às metas de alocação.

import { apiJson, type FieldLabels } from './research-api'
import {
  badge,
  errorNotice,
  field,
  fmtBrl,
  fmtNum,
  fmtPct,
  fmtSigned,
  fmtSignedPoints,
  h,
  isNum,
  notice,
  signClass,
  statCard,
  statGrid,
  tableWrap,
  td,
  th,
} from './research-dom'
import type { RebalanceResult, RebalanceRow, TabModule } from './research-types'

const FIELD_LABELS: FieldLabels = {
  positions: 'Posições e metas',
  contribution: 'Aporte adicional',
  bandPct: 'Banda de tolerância',
  allowSells: 'Permitir vendas',
}

const EXAMPLE_POSITIONS = [
  'ticker;quantidade;preço;meta (%)',
  'PETR4;100;38,50;40',
  'VALE3;100;61,20;30',
  'ITSA4;300;10,40;20',
  'BOVA11;10;128,00;10',
].join('\n')

const ACTION_LABEL: Record<RebalanceRow['action'], string> = { buy: 'compra', sell: 'venda', hold: 'manter' }
const ACTION_TONE: Record<RebalanceRow['action'], 'ok' | 'warn' | 'neutral'> = { buy: 'ok', sell: 'warn', hold: 'neutral' }

function signedBrl(value: number): HTMLElement {
  const sign = value > 0 ? '+' : value < 0 ? '−' : ''
  return h('span', { class: signClass(value) }, `${sign}${fmtBrl(Math.abs(value))}`)
}

function rowsTable(rows: RebalanceRow[]): HTMLElement {
  return tableWrap(
    h(
      'table',
      { class: 'quant-table' },
      h('caption', { class: 'sr-only' }, 'Ajustes sugeridos por ativo para voltar às metas'),
      h(
        'thead',
        null,
        h(
          'tr',
          null,
          th('Ativo', { left: true }),
          th('Valor atual'),
          th('Peso atual'),
          th('Meta'),
          th('Desvio'),
          th('Ação', { left: true }),
          th('Ajuste'),
          th('Valor do ajuste'),
          th('Qtd final')
        )
      ),
      h(
        'tbody',
        null,
        ...rows.map(row =>
          h(
            'tr',
            null,
            th(row.ticker, { scope: 'row', left: true }),
            td(fmtBrl(row.currentValue)),
            td(fmtPct(row.currentWeightPct / 100, 1)),
            td(fmtPct(row.targetWeightPct / 100, 1)),
            td(h('span', { class: signClass(row.driftPctPoints) }, fmtSignedPoints(row.driftPctPoints, 1))),
            td(badge(ACTION_TONE[row.action], ACTION_LABEL[row.action]), 't-left'),
            td(row.tradeQty === 0 ? '—' : fmtSigned(row.tradeQty, 0), signClass(row.tradeQty)),
            td(row.tradeValue === 0 ? '—' : signedBrl(row.tradeValue)),
            td(fmtNum(row.afterQty, 0))
          )
        )
      )
    )
  )
}

function renderResult(r: RebalanceResult): HTMLElement {
  const box = h('div', { class: 'quant-out' })
  const hasWarnings = Array.isArray(r.warnings) && r.warnings.length > 0

  box.appendChild(h('h4', { class: 'quant-subtitle' }, 'Ajustes para voltar às metas'))
  box.appendChild(
    statGrid(
      statCard('Patrimônio atual', fmtBrl(r.totalCurrent), 'valor de mercado das posições'),
      statCard('Aporte adicional', fmtBrl(r.contribution), 'novo dinheiro entrando na carteira'),
      statCard('Patrimônio após aporte', fmtBrl(r.totalAfter), 'base para calcular as metas'),
      statCard('Compras', fmtBrl(r.buysValue), isNum(r.tradedPct) ? `${fmtPct(r.tradedPct / 100, 1)} do patrimônio negociado` : null, 'q-pos'),
      statCard('Vendas', fmtBrl(r.sellsValue), r.allowSells ? 'sujeitas a custos e IR' : 'vendas desativadas neste cálculo', 'q-neg'),
      statCard('Caixa restante', fmtBrl(r.cashLeftover), 'sobra após arredondar para ações inteiras'),
      statCard('Maior desvio', fmtSignedPoints(r.maxDriftPctPoints, 1), `banda de tolerância: ${fmtNum(r.bandPct, 1)} p.p.`)
    )
  )

  if (hasWarnings) box.appendChild(notice('warn', 'Avisos do rebalanceamento', r.warnings))

  box.appendChild(h('h4', { class: 'quant-subtitle' }, 'Por ativo'))
  box.appendChild(rowsTable(Array.isArray(r.rows) ? r.rows : []))

  box.appendChild(
    notice('info', 'Como o cálculo funciona', [
      'O desvio compara o valor atual de cada ativo com a meta aplicada sobre o patrimônio já com o aporte.',
      'As quantidades são arredondadas para baixo em ações inteiras; o que sobra fica em caixa e não é investido automaticamente.',
      r.allowSells
        ? 'No modo com vendas, ativos acima da banda de tolerância são reduzidos para financiar os abaixo da meta.'
        : 'Sem vendas, apenas o aporte é distribuído entre os ativos abaixo da meta; sobrepesos continuam acima até o próximo rebalanceamento completo.',
      r.disclaimer ?? 'Ferramenta educacional de planejamento; não é recomendação de investimento.',
    ])
  )

  return box
}

export function createRebalanceTab(): TabModule {
  let loaded = false
  let busy = false
  let form!: HTMLFormElement
  let status!: HTMLElement
  let result!: HTMLElement
  let calcBtn!: HTMLButtonElement

  const control = <T extends HTMLElement>(id: string): T => form.querySelector<T>(`#${id}`) as T

  function buildQuery(): string {
    const params = new URLSearchParams()
    params.set('positions', control<HTMLTextAreaElement>('q-reb-positions').value)
    params.set('contribution', control<HTMLInputElement>('q-reb-contribution').value.trim())
    params.set('band', control<HTMLInputElement>('q-reb-band').value.trim())
    const allowSells = control<HTMLInputElement>('q-reb-sells').checked
    params.set('allowSells', allowSells ? '1' : '0')
    return params.toString()
  }

  async function calculate(): Promise<void> {
    if (busy) return
    if (!form.reportValidity()) return
    busy = true
    calcBtn.disabled = true
    status.replaceChildren()
    try {
      const data = await apiJson<RebalanceResult>(`/api/risk/rebalance?${buildQuery()}`, {}, { timeoutMs: 30_000, labels: FIELD_LABELS })
      result.replaceChildren(renderResult(data))
    } catch (error) {
      result.replaceChildren()
      status.replaceChildren(errorNotice(error))
    } finally {
      busy = false
      calcBtn.disabled = false
    }
  }

  return {
    mount(panel) {
      const textarea = h('textarea', { rows: 6, spellcheck: false, autocomplete: 'off', placeholder: 'ticker;quantidade;preço;meta (%)' }, EXAMPLE_POSITIONS)
      const number = (attrs: Record<string, string | number | boolean>) => h('input', { type: 'number', inputmode: 'decimal', ...attrs })
      const sells = h('input', { type: 'checkbox', id: 'q-reb-sells', checked: true })

      form = h('form', { class: 'quant-form', 'aria-label': 'Rebalanceamento da carteira' })
      form.append(
        field(
          'q-reb-positions',
          'Posições atuais e metas (uma por linha)',
          textarea,
          'Separador `;` (ou tab). Campos: ticker; quantidade; preço atual; meta em % do patrimônio. As metas precisam somar 100%. Aceita decimais com vírgula.'
        ),
        h(
          'div',
          { class: 'quant-form-grid' },
          field('q-reb-contribution', 'Aporte adicional (R$, opcional)', number({ min: 0, max: 1e12, step: 0.01, value: 5000 }), 'Dinheiro novo que entra antes de rebalancear. Use 0 para só reorganizar o que já existe.'),
          field('q-reb-band', 'Banda de tolerância (p.p.)', number({ min: 0, max: 20, step: 0.1, value: 1 }), 'Desvios menores que a banda não geram ajuste no modo com vendas (0 a 20).'),
          h(
            'div',
            { class: 'form-group quant-check-field' },
            h('label', { class: 'quant-check-label' }, sells, ' Permitir vendas dos ativos acima da meta')
          )
        ),
        h(
          'div',
          { class: 'quant-actions' },
          (calcBtn = h('button', { type: 'submit', class: 'primary-btn quant-btn' }, 'Calcular ajustes')),
          h(
            'button',
            {
              type: 'button',
              class: 'quant-btn-secondary',
              onClick: () => {
                textarea.value = EXAMPLE_POSITIONS
                control<HTMLInputElement>('q-reb-contribution').value = '5000'
                control<HTMLInputElement>('q-reb-band').value = '1'
                sells.checked = true
                void calculate()
              },
            },
            'Usar exemplo'
          )
        )
      )
      form.addEventListener('submit', event => {
        event.preventDefault()
        void calculate()
      })

      status = h('div', { class: 'quant-status', role: 'status', 'aria-live': 'polite' })
      result = h('div', { class: 'quant-out', 'aria-live': 'polite' })

      panel.append(
        h(
          'p',
          { class: 'quant-lead' },
          'Compare a sua carteira atual com as metas de alocação e veja quanto comprar ou vender de cada ativo, com ou sem um novo aporte. Os valores iniciam como exemplo: ajuste aos seus números e recalcule.'
        ),
        form,
        status,
        result
      )
    },
    onShow() {
      if (!loaded) {
        loaded = true
        void calculate()
      }
    },
  }
}
