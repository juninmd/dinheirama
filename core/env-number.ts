/**
 * Número de variável de ambiente. `Number("")` é 0 e `Number("abc")` é NaN, e
 * `??` só cobre `undefined`: `ALERT_CHECK_INTERVAL_MS=` virava um loop de ~1 ms.
 * Vazio, não numérico ou abaixo de `min` cai no padrão.
 */
export function envNumber(raw: string | undefined, fallback: number, min = Number.NEGATIVE_INFINITY): number {
  if (raw === undefined || raw.trim() === '') return fallback
  const value = Number(raw)
  return Number.isFinite(value) && value >= min ? value : fallback
}

/** Hora UTC do resumo diário (padrão 11 = 08h BRT). Vazio era 0: o resumo saía à meia-noite UTC. */
export function normalizeUtcHour(raw: string | number | undefined): number {
  if (typeof raw === 'string' && raw.trim() === '') return 11
  const value = Number(raw)
  if (!Number.isFinite(value)) return 11
  return ((Math.trunc(value) % 24) + 24) % 24
}
