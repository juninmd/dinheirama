import { h } from '../research-dom'
import { pathFor, type Route, type View } from '../router'
import { STACK, errorState, loadingPanel, skeleton, viewHeader } from '../ui/components'
import { icon } from '../ui/icons'
import type { ResearchHandle } from '../research'

// O módulo de pesquisa quantitativa (a maior parte do JS) só é baixado na primeira visita (ou ao passar o mouse no menu).
let loader: Promise<typeof import('../research')> | null = null
export function preloadQuant(): Promise<typeof import('../research')> {
  loader ??= import('../research').catch(error => {
    loader = null
    throw error
  })
  return loader
}

export function createQuantView(): View {
  const el = h('div', { class: STACK })
  const root = h('div', { class: 'quant-root card' })
  el.append(
    viewHeader({ title: 'Pesquisa quantitativa', subtitle: 'Fatores, backtest, carteira robusta, IPS, dimensionamento de posição, rebalanceamento, imposto e diário de decisões. Ferramentas para estudar e testar ideias, sempre com as limitações à vista.' }),
    h('div', { class: 'flex items-start gap-3 rounded-md border border-line bg-info-soft px-4 py-3 text-sm leading-normal text-fg-2 [&_.icon]:mt-0.5 [&_.icon]:text-info' }, icon('info', 18), h('p', null, 'Resultados de backtest são históricos e carregam vieses (sobrevivência, dados e custos). Eles ajudam a estudar uma ideia — não a prometer retorno.')),
    root
  )

  let handle: ResearchHandle | null = null
  let starting: Promise<void> | null = null
  let pendingTab: string | undefined

  function start(tab: string | undefined): Promise<void> {
    pendingTab = tab
    root.replaceChildren(loadingPanel('Carregando a pesquisa quantitativa…', skeleton(44), skeleton(200)))
    return preloadQuant()
      .then(({ initResearch, QUANT_TABS }) => {
        root.replaceChildren()
        const initial = pendingTab && QUANT_TABS.includes(pendingTab) ? pendingTab : undefined
        handle = initResearch(root, {
          initial,
          onSelect: id => {
            // reflete a aba na URL sem disparar o roteador (permite copiar o link da aba aberta)
            const target = pathFor('quant', [id])
            if (location.hash !== target) history.replaceState(null, '', target)
          },
        })
      })
      .catch(error => {
        root.replaceChildren(errorState(error, () => void start(pendingTab)))
      })
      .finally(() => {
        starting = null
      })
  }

  return {
    el,
    show(route: Route) {
      const tab = route.segments[0]
      pendingTab = tab
      if (handle) {
        handle.show(tab)
        return
      }
      starting ??= start(tab)
    },
  }
}
