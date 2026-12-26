import { describe, expect, test } from 'bun:test'
import { parseBrNumber } from '../src/ui/parse-number.ts'

describe('parseBrNumber (formulário de alertas)', () => {
  test('milhar com ponto e decimal com vírgula', () => {
    expect(parseBrNumber('R$ 70.000')).toBe(70000)
    expect(parseBrNumber('1.234.567')).toBe(1234567)
    expect(parseBrNumber('0.500')).toBe(0.5)
    expect(parseBrNumber('1.234,56')).toBe(1234.56)
    expect(parseBrNumber('42,50')).toBe(42.5)
  })
  test('ponto decimal que não é grupo de 3 continua decimal', () => {
    expect(parseBrNumber('42.50')).toBe(42.5)
    expect(parseBrNumber('42.5')).toBe(42.5)
    expect(parseBrNumber('70000')).toBe(70000)
  })
  test('vazio e texto não viram número', () => {
    expect(parseBrNumber('')).toBeNull()
    expect(parseBrNumber('abc')).toBeNull()
  })
  test('formatos que o Number() aceitaria são rejeitados', () => {
    // Antes: "1e3" virava 1000, "0x10" virava 16 e "1.234,56.78" virava 1234.5678.
    expect(parseBrNumber('1e3')).toBeNull()
    expect(parseBrNumber('0x10')).toBeNull()
    expect(parseBrNumber('1.234,56.78')).toBeNull()
    expect(parseBrNumber('42,50,10')).toBeNull()
    expect(parseBrNumber('+70.000')).toBe(70000)
  })
})
