// Episódios de drawdown: pico, vale, recuperação e duração de cada queda do patrimônio.

export interface DrawdownEpisode {
  peakDate: string
  troughDate: string
  recoveryDate: string | null
  /** Queda do pico ao vale (fração negativa, ex.: -0,18 = -18%). */
  depth: number
  peakEquity: number
  troughEquity: number
  /** Pregões do pico ao vale. */
  declineDays: number
  /** Pregões do vale até recuperar o pico anterior; null se ainda não recuperou. */
  recoveryDays: number | null
  /** Pregões do pico até a recuperação; null se ainda não recuperou. */
  totalDays: number | null
  ongoing: boolean
}

export interface DrawdownSummary {
  /** Até `topN` piores episódios (mais profundos primeiro). */
  top: DrawdownEpisode[]
  episodes: number
  /** Queda do último ponto em relação ao pico anterior (0 se está no pico). */
  currentDrawdown: number
  /** Fração dos pontos da série abaixo do pico anterior. */
  timeInDrawdownPct: number
  /** Maior tempo de recuperação (em pregões) entre episódios já recuperados. */
  longestRecoveryDays: number | null
}

interface OpenEpisode {
  peakIndex: number
  peakEquity: number
  troughIndex: number
  troughEquity: number
}

export function drawdownEpisodes(dates: string[], equity: number[]): DrawdownEpisode[] {
  const n = Math.min(dates.length, equity.length)
  const out: DrawdownEpisode[] = []
  if (n < 2) return out

  let peakIndex = 0
  let peakEquity = equity[0] as number
  let open: OpenEpisode | null = null

  for (let i = 1; i < n; i++) {
    const value = equity[i] as number
    if (value >= peakEquity) {
      if (open) {
        const recoveryDays = i - open.troughIndex
        out.push({
          peakDate: dates[open.peakIndex] as string,
          troughDate: dates[open.troughIndex] as string,
          recoveryDate: dates[i] as string,
          depth: open.troughEquity / open.peakEquity - 1,
          peakEquity: open.peakEquity,
          troughEquity: open.troughEquity,
          declineDays: open.troughIndex - open.peakIndex,
          recoveryDays,
          totalDays: i - open.peakIndex,
          ongoing: false,
        })
        open = null
      }
      peakIndex = i
      peakEquity = value
    } else if (!open) {
      open = { peakIndex, peakEquity, troughIndex: i, troughEquity: value }
    } else if (value < open.troughEquity) {
      open.troughIndex = i
      open.troughEquity = value
    }
  }

  if (open) {
    out.push({
      peakDate: dates[open.peakIndex] as string,
      troughDate: dates[open.troughIndex] as string,
      recoveryDate: null,
      depth: open.troughEquity / open.peakEquity - 1,
      peakEquity: open.peakEquity,
      troughEquity: open.troughEquity,
      declineDays: open.troughIndex - open.peakIndex,
      recoveryDays: null,
      totalDays: null,
      ongoing: true,
    })
  }

  return out
}

export function summarizeDrawdowns(dates: string[], equity: number[], topN = 5): DrawdownSummary {
  const n = Math.min(dates.length, equity.length)
  const episodes = drawdownEpisodes(dates, equity)
  if (n === 0) {
    return { top: [], episodes: 0, currentDrawdown: 0, timeInDrawdownPct: 0, longestRecoveryDays: null }
  }

  let peak = equity[0] as number
  let below = 0
  for (let i = 0; i < n; i++) {
    const v = equity[i] as number
    if (v >= peak) peak = v
    else below++
  }
  const last = equity[n - 1] as number
  const recovered = episodes.filter(e => e.recoveryDays !== null)
  const longestRecoveryDays = recovered.length > 0 ? Math.max(...recovered.map(e => e.recoveryDays as number)) : null

  const top = [...episodes].sort((a, b) => a.depth - b.depth).slice(0, Math.max(0, Math.floor(topN)))

  return {
    top,
    episodes: episodes.length,
    currentDrawdown: peak > 0 ? last / peak - 1 : 0,
    timeInDrawdownPct: n > 0 ? below / n : 0,
    longestRecoveryDays,
  }
}
