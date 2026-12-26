import * as fs from 'fs'
import * as path from 'path'
import { mapPool } from './cache.ts'
import { signalLabel } from './signal-label.ts'
import { sendTelegram } from './telegram-daily.ts'

export interface Alert {
  id: string
  ticker: string
  type: 'price' | 'rsi' | 'ml_signal'
  condition: 'above' | 'below' | 'action_equals'
  value: number | string // numeric threshold or action like 'buy'/'sell'
  status: 'active' | 'triggered' | 'disabled'
  createdAt: string
  lastTriggeredAt: string | null
  triggerCount: number
  lastCheckedValue: number | string | null
}

export interface AlertHistory {
  id: string
  alertId: string
  ticker: string
  type: 'price' | 'rsi' | 'ml_signal'
  condition: string
  targetValue: number | string
  triggeredValue: number | string
  triggeredAt: string
  message: string
}

const ALERTS_DIR = process.env.ALERTS_DIR || path.join(import.meta.dir, '..', 'data')
const ALERTS_FILE = path.join(ALERTS_DIR, 'alerts.json')
const HISTORY_FILE = path.join(ALERTS_DIR, 'alerts_history.json')

let alertsCache: Alert[] = []
/** Versão do alerts.json que está em `alertsCache`; null = ainda não lido. */
let alertsVersion: string | null = null
let historyCache: AlertHistory[] = []
let isChecking = false

// Helper to ensure data directory exists
function ensureDirExists() {
  try {
    if (!fs.existsSync(ALERTS_DIR)) {
      fs.mkdirSync(ALERTS_DIR, { recursive: true })
    }
  } catch (err) {
    console.error('[alerts] Error creating directory:', err)
  }
}

/** Identifica o conteúdo em disco sem ler o arquivo; '' = não existe. O rename troca o inode a cada gravação. */
function fileVersion(file: string): string {
  const stat = fs.statSync(file, { throwIfNoEntry: false })
  return stat ? `${stat.ino}:${stat.mtimeMs}:${stat.size}` : ''
}

// Write to a temp file and rename: a crash mid-write must never leave a truncated JSON that wipes every alert.
function writeJsonAtomic(file: string, data: unknown): string {
  const tmp = `${file}.${process.pid}.tmp`
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf-8')
  const version = fileVersion(tmp) // o rename preserva inode, data e tamanho
  fs.renameSync(tmp, file)
  return version
}

// Keep an unreadable file aside so the next save does not overwrite the user's data.
function quarantine(file: string): void {
  try {
    fs.renameSync(file, `${file}.corrupt-${Date.now()}`)
  } catch (err) {
    console.error('[alerts] Could not quarantine corrupt file:', err)
  }
}

function readJsonArray<T>(file: string): T[] {
  if (!fs.existsSync(file)) return []
  try {
    const parsed: unknown = JSON.parse(fs.readFileSync(file, 'utf-8'))
    if (Array.isArray(parsed)) return parsed as T[]
    throw new Error('expected a JSON array')
  } catch (err) {
    console.error(`[alerts] Error reading ${path.basename(file)}, moving it aside:`, err)
    quarantine(file)
    return []
  }
}

export function loadAlerts(): Alert[] {
  ensureDirExists()
  // Versão antes da leitura: uma gravação no meio do caminho provoca nova leitura, nunca dado velho.
  alertsVersion = fileVersion(ALERTS_FILE)
  alertsCache = readJsonArray<Alert>(ALERTS_FILE)
  return alertsCache
}

export function saveAlerts(): void {
  ensureDirExists()
  try {
    alertsVersion = writeJsonAtomic(ALERTS_FILE, alertsCache)
  } catch (err) {
    console.error('[alerts] Error writing alerts file:', err)
  }
}

export function loadHistory(): AlertHistory[] {
  ensureDirExists()
  historyCache = readJsonArray<AlertHistory>(HISTORY_FILE)
  return historyCache
}

export function saveHistory(): void {
  ensureDirExists()
  try {
    writeJsonAtomic(HISTORY_FILE, historyCache)
  } catch (err) {
    console.error('[alerts] Error writing history file:', err)
  }
}

/**
 * Alertas atuais. A API e o bot do Telegram são processos separados sobre o mesmo alerts.json: se o outro gravou,
 * relê antes de responder. Sem isso, o servidor ignorava o alerta do bot e o apagava na gravação seguinte.
 */
export function getAlerts(): Alert[] {
  const version = fileVersion(ALERTS_FILE)
  const unchanged = alertsVersion !== null && (version === alertsVersion || version === '')
  return unchanged ? alertsCache : loadAlerts()
}

export function getHistory(): AlertHistory[] {
  return historyCache.length ? historyCache : loadHistory()
}

export function addAlert(newAlert: Omit<Alert, 'id' | 'createdAt' | 'status' | 'triggerCount' | 'lastTriggeredAt' | 'lastCheckedValue'>): Alert {
  const alerts = getAlerts()
  const alert: Alert = {
    ...newAlert,
    id: 'alt_' + Math.random().toString(36).substring(2, 9) + Date.now().toString(36).substring(4),
    status: 'active',
    createdAt: new Date().toISOString(),
    lastTriggeredAt: null,
    triggerCount: 0,
    lastCheckedValue: null
  }
  alerts.push(alert)
  saveAlerts()
  console.log(`[alerts] Added alert ${alert.id} for ${alert.ticker}`)
  return alert
}

export function deleteAlert(id: string): boolean {
  const alerts = getAlerts()
  const idx = alerts.findIndex(a => a.id === id)
  if (idx === -1) return false
  alerts.splice(idx, 1)
  saveAlerts()
  console.log(`[alerts] Deleted alert ${id}`)
  return true
}

export function toggleAlert(id: string, enable: boolean): boolean {
  const alerts = getAlerts()
  const alert = alerts.find(a => a.id === id)
  if (!alert) return false
  alert.status = enable ? 'active' : 'disabled'
  saveAlerts()
  console.log(`[alerts] Toggled alert ${id} to ${alert.status}`)
  return true
}

export function clearHistory(): void {
  historyCache = []
  saveHistory()
  console.log(`[alerts] Alert history cleared`)
}

export async function checkAlertsOnce(
  buildAssetSnapshotFn: (asset: { ticker: string; name: string; assetClass: 'stock' | 'crypto'; thesis: string }) => Promise<any>
): Promise<AlertHistory[]> {
  if (isChecking) {
    console.log('[alerts] Check already in progress, skipping...')
    return []
  }
  isChecking = true

  try {
    const activeAlerts = getAlerts().filter(a => a.status === 'active')
    if (activeAlerts.length === 0) return []

    console.log(`[alerts] Checking ${activeAlerts.length} active alerts...`)
    const triggeredHistory: AlertHistory[] = []
  
    // Unique tickers that we need snapshots for
    const uniqueTickers = Array.from(new Set(activeAlerts.map(a => a.ticker)))
    const snapshots = new Map<string, any>()

    // Load snapshots for unique tickers (em paralelo limitado: um ticker lento não atrasa os demais)
    await mapPool(uniqueTickers, 4, async ticker => {
      try {
        const assetClass = ticker.endsWith('-USD') ? 'crypto' as const : 'stock' as const
        const snapshot = await buildAssetSnapshotFn({
          ticker,
          name: ticker,
          assetClass,
          thesis: 'Alert verification'
        })
        if (snapshot) {
          snapshots.set(ticker, snapshot)
        }
      } catch (err: any) {
        console.error(`[alerts] Failed to build snapshot for alert check of ${ticker}:`, err.message)
      }
    })

    // Evaluate alerts
    let stateChanged = false
    const history = getHistory()

    // Relê depois da espera pelas cotações: um alerta removido ou pausado nesse meio-tempo não dispara nem volta à lista.
    for (const alert of getAlerts().filter(a => a.status === 'active')) {
      const snapshot = snapshots.get(alert.ticker)
      if (!snapshot) continue

      let trigger = false
      let currentVal: number | string | null = null
      let reason = ''

      if (alert.type === 'price') {
        currentVal = snapshot.price
        if (currentVal != null) {
          const threshold = Number(alert.value)
          if (alert.condition === 'above' && currentVal > threshold) {
            trigger = true
            reason = `preço atual (${currentVal.toFixed(2)}) subiu acima do limite (${threshold.toFixed(2)})`
          } else if (alert.condition === 'below' && currentVal < threshold) {
            trigger = true
            reason = `preço atual (${currentVal.toFixed(2)}) caiu abaixo do limite (${threshold.toFixed(2)})`
          }
        }
      } else if (alert.type === 'rsi') {
        currentVal = snapshot.rsi
        if (currentVal != null) {
          const threshold = Number(alert.value)
          if (alert.condition === 'above' && currentVal > threshold) {
            trigger = true
            reason = `RSI atual (${currentVal.toFixed(0)}) subiu acima do limite (${threshold.toFixed(0)})`
          } else if (alert.condition === 'below' && currentVal < threshold) {
            trigger = true
            reason = `RSI atual (${currentVal.toFixed(0)}) caiu abaixo do limite (${threshold.toFixed(0)})`
          }
        }
      } else if (alert.type === 'ml_signal') {
        // alert on ML action match
        currentVal = snapshot.action // buy, sell, hold
        const targetAction = String(alert.value).toLowerCase()
        if (currentVal === targetAction) {
          // Only trigger if last checked value was different, to avoid duplicate alerts every check
          if (alert.lastCheckedValue !== currentVal) {
            trigger = true
            reason = `sinal do modelo mudou de ${signalLabel(alert.lastCheckedValue)} para ${signalLabel(currentVal)}`
          }
        }
      }

      // Always update lastCheckedValue
      if (currentVal !== null && alert.lastCheckedValue !== currentVal) {
        alert.lastCheckedValue = currentVal
        stateChanged = true
      }

      if (trigger) {
        alert.status = 'triggered'
        alert.lastTriggeredAt = new Date().toISOString()
        alert.triggerCount += 1
        stateChanged = true

        const message = `🚨 <b>Alerta Disparado!</b>\n\nAtivo: <b>${alert.ticker}</b>\nTipo: <code>${alert.type.toUpperCase()}</code>\nMotivo: ${reason}\n\n<i>Preço: ${snapshot.price?.toFixed(2) ?? 'N/A'} | RSI: ${snapshot.rsi?.toFixed(0) ?? 'N/A'} | Sinal: ${signalLabel(snapshot.action)}</i>`
      
        const historyItem: AlertHistory = {
          id: 'hist_' + Math.random().toString(36).substring(2, 9) + Date.now().toString(36).substring(4),
          alertId: alert.id,
          ticker: alert.ticker,
          type: alert.type,
          condition: alert.condition,
          targetValue: alert.value,
          triggeredValue: currentVal ?? 'N/A',
          triggeredAt: alert.lastTriggeredAt,
          message
        }

        triggeredHistory.push(historyItem)
        history.unshift(historyItem)

        // Send telegram notification (non-blocking)
        try {
          console.log(`[alerts] Triggered ${alert.id} sending to Telegram...`)
          sendTelegram(message).catch(err => {
            console.error(`[alerts] Telegram send failed for alert ${alert.id}:`, err.message)
          })
        } catch (err: any) {
          console.error(`[alerts] Telegram notification threw error:`, err.message)
        }
      }
    }

    if (stateChanged) {
      saveAlerts()
    }

    if (triggeredHistory.length > 0) {
      saveHistory()
      console.log(`[alerts] Dispatched ${triggeredHistory.length} alerts`)
    }

    return triggeredHistory
  } finally {
    isChecking = false
  }
}

export function startAlertsCheckLoop(
  buildAssetSnapshotFn: (asset: { ticker: string; name: string; assetClass: 'stock' | 'crypto'; thesis: string }) => Promise<any>,
  intervalMs = 60000
): any {
  console.log(`[alerts] Starting alerts checking daemon. Interval: ${intervalMs / 1000}s`)
  // Initial load
  loadAlerts()
  loadHistory()
  
  const timer = setInterval(() => {
    checkAlertsOnce(buildAssetSnapshotFn).catch(err => {
      console.error('[alerts] Error in alerts check loop:', err)
    })
  }, intervalMs)

  return timer
}
