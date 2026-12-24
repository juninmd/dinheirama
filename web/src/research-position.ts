// Sub-aba "Posição": dimensionamento de posição com orçamento de risco (position sizing).

import { apiJson, type FieldLabels } from './research-api'
import {
  errorNotice,
  field,
  fmtBrl,
  fmtNum,
  fmtPct,
  h,
  isNum,
  notice,
  statCard,
  statGrid,
} from './research-dom'
import type { PositionResult, TabModule } from './research-types'

const FIELD_LABELS: FieldLabels = {
  capital: 'Capital total',
  riskPct: 'Risco por operação (%)',
  entry: 'Preço de entrada',
  stop: 'Stop loss',
  maxPositionPct: 'Posição máxima (%)',
  target: 'Alvo',
}

export function createPositionTab(): TabModule {
  let loaded = false
  let busy = false
  let form!: HTMLFormElement
  let status!: HTMLElement
  let result!: HTMLElement
  let calcBtn!: HTMLButtonElement

  const control = <T extends HTMLElement>(id: string): T => form.querySelector<T>(`#${id}`) as T

  function buildQuery(): string {
    const params = new URLSearchParams()
    const num = (id: string): string => control<HTMLInputElement>(id).value.trim()
    params.set('capital', num('q-pos-capital'))
    params.set('riskPct', num('q-pos-risk'))
    params.set('entry', num('q-pos-entry'))
    params.set('stop', num('q-pos-stop'))
    params.set('maxPositionPct', num('q-pos-max'))
    const target = num('q-pos-target')
    if (target !== '') params.set('target', target)
    return params.toString()
  }

  function renderResult(r: PositionResult): void {
    const target = isNum(r.target) && isNum(r.rewardRiskRatio) && isNum(r.potentialProfit) && isNum(r.breakEvenWinRatePct)
    const ratioClass = target ? (r.rewardRiskRatio! >= 2 ? 'q-pos' : r.rewardRiskRatio! >= 1 ? '' : 'q-warn') : ''
    const box = h('div', { class: 'quant-out' })

    box.appendChild(h('h4', { class: 'quant-subtitle' }, 'Resultado do dimensionamento'))
    box.appendChild(
      statGrid(
        statCard(
          'Ações a comprar',
          fmtNum(r.qty, 0),
          r.limitedBy === 'position-cap' ? 'limitado pelo teto de posição' : 'limitado pelo orçamento de risco'
        ),
        statCard('Valor da posição', fmtBrl(r.positionValue), `${fmtPct(r.positionPct / 100, 1)} do capital`),
        statCard('Risco no stop', fmtBrl(r.riskAmount), `${fmtPct(r.riskPctActual / 100, 2)} do capital`, 'q-neg'),
        statCard('Distância do stop', fmtPct(r.stopDistancePct / 100, 1), `${fmtBrl(r.riskPerShare)} por ação`),
        target ? statCard('Relação risco/retorno', `${fmtNum(r.rewardRiskRatio, 2)}×`, 'ganho potencial ÷ perda no stop', ratioClass) : null,
        target ? statCard('Ganho potencial', fmtBrl(r.potentialProfit), `até o alvo de ${fmtBrl(r.target)}`, 'q-pos') : null,
        target ? statCard('Acerto de equilíbrio', fmtPct(r.breakEvenWinRatePct! / 100, 1), 'taxa mínima de acerto para empatar no longo prazo') : null
      )
    )

    if (r.warnings.length > 0) box.appendChild(notice('warn', 'Atenção ao dimensionamento', r.warnings))

    box.appendChild(
      h(
        'details',
        { class: 'quant-details' },
        h('summary', null, 'Memória de cálculo'),
        h(
          'ul',
          { class: 'quant-list' },
          h('li', null, `Orçamento de risco: ${fmtPct(r.riskPct / 100, 2)} de ${fmtBrl(r.capital)} = ${fmtBrl(r.riskBudget)}.`),
          h('li', null, `Teto de posição: ${fmtPct(r.maxPositionPct / 100, 0)} do capital = ${fmtBrl(r.maxPositionValue)}.`),
          h('li', null, `Perda por ação até o stop: ${fmtBrl(r.riskPerShare)}. Qtd pelo risco: ${fmtNum(r.qtyByRisk, 0)} ações.`),
          h('li', null, `Qtd pelo teto: ${fmtNum(r.qtyByCap, 0)} ações. Vale o menor dos dois: ${fmtNum(r.qty, 0)} ações.`)
        )
      )
    )
    box.appendChild(
      notice(
        'info',
        'Como usar sem transformar em palpite',
        [
          'O risco por operação é a perda máxima aceita se o stop for executado, não uma previsão de retorno.',
          'Defina o stop pela estrutura ou volatilidade do ativo antes de calcular a quantidade; se o preço já passou do ponto de entrada, recalcule.',
          r.disclaimer,
        ]
      )
    )
    result.replaceChildren(box)
  }

  async function calculate(): Promise<void> {
    if (busy) return
    if (!form.reportValidity()) return
    busy = true
    calcBtn.disabled = true
    status.replaceChildren()
    try {
      const data = await apiJson<PositionResult>(`/api/risk/position?${buildQuery()}`, {}, { timeoutMs: 30_000, labels: FIELD_LABELS })
      renderResult(data)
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
      const number = (attrs: Record<string, string | number | boolean>) => h('input', { type: 'number', inputmode: 'decimal', ...attrs })
      form = h('form', { class: 'quant-form', 'aria-label': 'Dimensionamento de posição' })
      form.append(
        h(
          'div',
          { class: 'quant-form-grid' },
          field('q-pos-capital', 'Capital total (R$)', number({ min: 100, max: 1e12, step: 0.01, value: 50000, required: true }), 'Patrimônio que você aceita arriscar em ações.'),
          field('q-pos-risk', 'Risco por operação (%)', number({ min: 0.05, max: 10, step: 0.05, value: 1, required: true }), 'Perda máxima aceita se o stop for executado (0,05 a 10).'),
          field('q-pos-entry', 'Preço de entrada (R$)', number({ min: 0.01, step: 0.01, value: 38.5, required: true }), 'Preço que você pagaria hoje.'),
          field('q-pos-stop', 'Stop loss (R$)', number({ min: 0.01, step: 0.01, value: 35, required: true }), 'Preço que invalida a tese; deve ficar abaixo da entrada.'),
          field('q-pos-max', 'Posição máxima (%)', number({ min: 1, max: 100, step: 1, value: 20, required: true }), 'Teto do capital em um único ativo (1 a 100).'),
          field('q-pos-target', 'Alvo (R$, opcional)', number({ min: 0.01, step: 0.01, value: 46 }), 'Opcional: acima da entrada. Calcula risco/retorno e acerto de equilíbrio.')
        ),
        h('div', { class: 'quant-actions' }, (calcBtn = h('button', { type: 'submit', class: 'primary-btn quant-btn' }, 'Calcular posição')))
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
          'Quantas ações comprar para perder no máximo uma fração definida do capital se o stop for acionado. Os valores iniciam como exemplo: ajuste aos seus números e recalcule.'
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
