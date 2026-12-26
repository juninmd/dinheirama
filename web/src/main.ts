import './styles/app.css'

import { h } from './research-dom'
import { GROUPS, MOBILE_PRIMARY, NAV, TITLES, type NavItem } from './nav'
import { type Route, type View, pathFor, parseRoute } from './router'
import { theme } from './store'
import { type IconName, icon } from './ui/icons'
import { errorState, loadingPanel, skeleton } from './ui/components'
import { createPalette } from './ui/palette'
import { toast } from './ui/toast'
import { createHomeView } from './views/home'
import { createQuantView, preloadQuant } from './views/quant'

type Factory = () => View

// Início e a casca da pesquisa quant entram no bundle inicial; as demais telas (e os gráficos que só elas usam)
// viram chunks próprios, baixados na primeira visita, ao passar o mouse/focar o menu ou quando o navegador fica ocioso.
const LOADERS: Record<string, () => Promise<Factory>> = {
  inicio: () => Promise.resolve(createHomeView),
  analisar: () => import('./views/analyze').then(m => m.createAnalyzeView),
  radar: () => import('./views/radar').then(m => m.createRadarView),
  simulacao: () => import('./views/montecarlo').then(m => m.createMonteCarloView),
  quant: () => Promise.resolve(createQuantView),
  noticias: () => import('./views/news').then(m => m.createNewsView),
  treino: () => import('./views/training').then(m => m.createTrainingView),
  alertas: () => import('./views/alerts').then(m => m.createAlertsView),
}

const factories = new Map<string, Factory>([
  ['inicio', createHomeView],
  ['quant', createQuantView],
])
const pending = new Map<string, Promise<Factory>>()

function loadFactory(id: string): Promise<Factory> {
  const ready = factories.get(id)
  if (ready) return Promise.resolve(ready)
  let promise = pending.get(id)
  if (!promise) {
    const loader = LOADERS[id] as () => Promise<Factory>
    promise = loader()
      .then(factory => {
        factories.set(id, factory)
        return factory
      })
      .finally(() => pending.delete(id))
    pending.set(id, promise)
  }
  return promise
}

function prefetch(id: string): void {
  if (id === 'quant') void preloadQuant().catch(() => undefined)
  else if (LOADERS[id]) void loadFactory(id).catch(() => undefined)
}

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T

theme.init()

// ---- Navegação (lateral no desktop, barra inferior no celular) -----------------

// no trilho de ícones (tablet) o rótulo some; na barra inferior ele sempre aparece
function navLink(item: NavItem, className: string, labelClass = '', label = item.label): HTMLAnchorElement {
  return h('a', { class: className, href: pathFor(item.id), 'data-nav': item.id, title: item.label }, icon(item.icon, 20), h('span', { class: labelClass || null }, label))
}

const GROUP_TITLE =
  'px-3 pt-4 pb-1.5 text-xs font-semibold text-fg-3 max-lg:mx-2 max-lg:my-2.5 max-lg:h-px max-lg:overflow-hidden max-lg:bg-line max-lg:p-0 max-lg:text-[0px]'

function buildNavigation(): void {
  const side = $('side-nav')
  for (const group of GROUPS) {
    side.appendChild(h('p', { class: GROUP_TITLE }, group))
    for (const item of NAV.filter(n => n.group === group)) side.appendChild(navLink(item, 'nav-link', 'max-lg:hidden'))
  }

  const bar = $('tab-bar')
  for (const id of MOBILE_PRIMARY) {
    const item = NAV.find(n => n.id === id)
    if (item) bar.appendChild(navLink(item, 'tab-link', '', item.short))
  }
  const more = h('button', { type: 'button', class: 'tab-link', id: 'more-btn', 'aria-haspopup': 'dialog', title: 'Mais ferramentas' }, icon('more', 20), h('span', null, 'Mais'))
  bar.appendChild(more)

  // folha "Mais": o que não cabe na barra + tema
  const sheet = h('dialog', { class: 'sheet', 'aria-label': 'Mais ferramentas' })
  const rest = NAV.filter(n => !MOBILE_PRIMARY.includes(n.id))
  sheet.append(
    h('div', { class: 'mx-auto mb-3.5 h-[5px] w-11 rounded-full bg-line-strong', 'aria-hidden': 'true' }),
    h('h2', { class: 'mb-2 text-lg font-bold' }, 'Mais ferramentas'),
    h('div', { class: 'grid gap-1' }, ...rest.map(item => h('a', { class: 'sheet-item', href: pathFor(item.id), 'data-nav': item.id, onClick: () => sheet.close() }, h('span', { class: 'explore-icon' }, icon(item.icon, 20)), h('span', { class: 'explore-text' }, h('strong', null, item.label), h('span', null, item.description))))),
    h('button', { type: 'button', class: 'btn btn-ghost mt-2 w-full', onClick: () => sheet.close() }, 'Fechar')
  )
  sheet.addEventListener('click', event => {
    if (event.target === sheet) sheet.close()
  })
  document.body.appendChild(sheet)
  more.addEventListener('click', () => sheet.showModal())

  // baixa a tela (e, no caso da pesquisa quant, a maior parte do JS) assim que o usuário demonstra interesse
  for (const link of document.querySelectorAll<HTMLElement>('a[data-nav]')) {
    const id = link.dataset.nav ?? ''
    link.addEventListener('pointerenter', () => prefetch(id), { once: true })
    link.addEventListener('focus', () => prefetch(id), { once: true })
  }
}

// ---- Roteamento entre views (montadas uma vez; o estado de cada uma sobrevive à navegação) ----

const views = new Map<string, View>()
let activeId = ''
let firstRender = true

function highlightNav(id: string): void {
  for (const link of document.querySelectorAll<HTMLElement>('[data-nav]')) {
    const active = link.dataset.nav === id
    if (active) link.setAttribute('aria-current', 'page')
    else link.removeAttribute('aria-current')
  }
  $('more-btn')?.classList.toggle('is-active', !MOBILE_PRIMARY.includes(id))
}

// placeholder enquanto o chunk de uma tela chega (só aparece se demorar, para não piscar em rede rápida)
const placeholder = h('div', { class: 'view', hidden: true })
let navToken = 0

function hideActive(): void {
  const previous = views.get(activeId)
  if (previous && !previous.el.hidden) {
    previous.el.hidden = true
    previous.hide?.()
  }
}

function renderRoute(): void {
  const route: Route = parseRoute()
  const id = LOADERS[route.id] ? route.id : 'inicio'
  const mine = ++navToken
  const factory = factories.get(id)
  if (factory) {
    placeholder.hidden = true
    activate(id, factory, route)
    return
  }

  document.title = `${TITLES[id] ?? 'Início'} · Dinheirama`
  highlightNav(id)
  const slow = window.setTimeout(() => {
    if (mine !== navToken) return
    hideActive()
    placeholder.replaceChildren(loadingPanel('Carregando a tela…', skeleton(40, '45%'), skeleton(220)))
    placeholder.hidden = false
  }, 150)
  loadFactory(id)
    .then(loaded => {
      if (mine !== navToken) return
      placeholder.hidden = true
      activate(id, loaded, route)
    })
    .catch(error => {
      if (mine !== navToken) return
      hideActive()
      placeholder.replaceChildren(errorState(error, renderRoute))
      placeholder.hidden = false
    })
    .finally(() => window.clearTimeout(slow))
}

function activate(id: string, factory: Factory, route: Route): void {
  const host = $('views')
  if (!placeholder.isConnected) host.appendChild(placeholder)

  let view = views.get(id)
  if (!view) {
    view = factory()
    view.el.classList.add('view', 'animate-view-in')
    view.el.hidden = true
    view.el.dataset.view = id
    host.appendChild(view.el)
    views.set(id, view)
  }

  if (activeId && activeId !== id) hideActive()
  const switched = activeId !== id
  activeId = id
  view.el.hidden = false
  document.title = `${TITLES[id] ?? 'Início'} · Dinheirama`
  highlightNav(id)
  view.show(route)

  if (!firstRender) {
    if (switched) window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior })
    // leitores de tela anunciam a nova tela; o foco não rola a página
    view.el.querySelector<HTMLElement>('.view-title')?.focus({ preventScroll: true })
  }
  firstRender = false
}

// ---- Barra superior, tema, rede e atalhos ---------------------------------------

function paintThemeButton(): void {
  const dark = theme.current() === 'dark'
  const button = $('theme-toggle')
  const name: IconName = dark ? 'sun' : 'moon'
  button.replaceChildren(icon(name, 20))
  const label = dark ? 'Mudar para o tema claro' : 'Mudar para o tema escuro'
  button.setAttribute('aria-label', label)
  button.title = label
}

function setupChrome(): void {
  $('search-trigger-icon').replaceChildren(icon('search', 18))
  $('disclaimer-icon').replaceChildren(icon('alert', 16))
  const mac = /Mac|iPhone|iPad/.test(navigator.platform)
  $('search-kbd').textContent = mac ? '⌘ K' : 'Ctrl K'

  const palette = createPalette()
  $('open-palette').addEventListener('click', () => palette.open())
  document.addEventListener('keydown', event => {
    const target = event.target as HTMLElement | null
    const typing = target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement || target?.isContentEditable === true
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault()
      palette.open()
    } else if (event.key === '/' && !typing && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault()
      palette.open()
    }
  })

  paintThemeButton()
  theme.subscribe(paintThemeButton)
  $('theme-toggle').addEventListener('click', () => theme.toggle())

  const net = $('net-status')
  const paintNet = (): void => {
    net.hidden = navigator.onLine
    net.replaceChildren(icon('alert', 14), 'Offline')
  }
  paintNet()
  window.addEventListener('online', () => {
    paintNet()
    toast('Conexão restaurada', 'success', 2500)
  })
  window.addEventListener('offline', () => {
    paintNet()
    toast('Você está offline. Algumas funções podem não funcionar.', 'error')
  })
}

buildNavigation()
setupChrome()
window.addEventListener('hashchange', renderRoute)
renderRoute()

// com o navegador ocioso, deixa as outras telas prontas: a navegação segue instantânea depois do primeiro carregamento
const idle: (cb: () => void) => void = 'requestIdleCallback' in window ? cb => window.requestIdleCallback(cb, { timeout: 4000 }) : cb => window.setTimeout(cb, 2000)
idle(() => {
  for (const id of Object.keys(LOADERS)) if (id !== 'quant') prefetch(id)
})
