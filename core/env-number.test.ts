import { describe, expect, test } from 'bun:test'
import { envNumber, normalizeUtcHour } from './env-number.ts'

describe('envNumber', () => {
  test('ausente, vazio ou não numérico usa o padrão', () => {
    expect(envNumber(undefined, 60000)).toBe(60000)
    expect(envNumber('', 60000)).toBe(60000)
    expect(envNumber('   ', 0.105)).toBe(0.105)
    expect(envNumber('abc', 60000)).toBe(60000)
  })
  test('abaixo do mínimo usa o padrão; valor válido passa', () => {
    expect(envNumber('0', 60000, 1000)).toBe(60000)
    expect(envNumber('30000', 60000, 1000)).toBe(30000)
    expect(envNumber('0', 0.105)).toBe(0)
    expect(envNumber('0.12', 0.105)).toBe(0.12)
  })

  test('hora do resumo: vazio e lixo usam 11 UTC; valores dão a volta em 24', () => {
    expect(normalizeUtcHour('')).toBe(11)
    expect(normalizeUtcHour('abc')).toBe(11)
    expect(normalizeUtcHour(undefined)).toBe(11)
    expect(normalizeUtcHour('0')).toBe(0)
    expect(normalizeUtcHour('25')).toBe(1)
    expect(normalizeUtcHour(-1)).toBe(23)
  })
})
