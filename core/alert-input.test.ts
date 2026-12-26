import { describe, expect, test } from 'bun:test'
import { alertTypeFrom, parseAlertInput, parseBrNumber } from './alert-input.ts'

describe('parseAlertInput', () => {
  test('aceita alerta de preço e normaliza ticker e valor numérico em string', () => {
    const r = parseAlertInput({ ticker: ' petr4.sa ', type: 'price', condition: 'above', value: '35.5' })
    expect(r).toEqual({ ok: true, value: { ticker: 'PETR4.SA', type: 'price', condition: 'above', value: 35.5 } })
  })

  test('aceita sinal de ML com ação em qualquer caixa', () => {
    const r = parseAlertInput({ ticker: 'VALE3.SA', type: 'ml_signal', condition: 'action_equals', value: 'BUY' })
    expect(r).toMatchObject({ ok: true, value: { value: 'buy' } })
  })

  test.each([
    ['tipo desconhecido', { ticker: 'PETR4.SA', type: 'foo', condition: 'above', value: 1 }],
    ['ticker fora do formato B3', { ticker: '<script>', type: 'price', condition: 'above', value: 1 }],
    ['condição inválida para preço', { ticker: 'PETR4.SA', type: 'price', condition: 'action_equals', value: 1 }],
    ['valor não numérico', { ticker: 'PETR4.SA', type: 'price', condition: 'below', value: 'abc' }],
    ['valor NaN/Infinity', { ticker: 'PETR4.SA', type: 'price', condition: 'below', value: Infinity }],
    ['preço <= 0', { ticker: 'PETR4.SA', type: 'price', condition: 'below', value: 0 }],
    ['RSI fora de 0..100', { ticker: 'PETR4.SA', type: 'rsi', condition: 'above', value: 150 }],
    ['ação de ML inexistente', { ticker: 'PETR4.SA', type: 'ml_signal', condition: 'action_equals', value: 'moon' }],
    ['corpo não é objeto', null],
  ])('rejeita %s', (_name, body) => {
    expect(parseAlertInput(body).ok).toBe(false)
  })
})

describe('parseBrNumber (valor do /alerta)', () => {
  test('vírgula decimal e milhar com ponto', () => {
    expect(parseBrNumber('42,50')).toBe(42.5)
    expect(parseBrNumber('R$ 1.234,56')).toBe(1234.56)
    expect(parseBrNumber('42.50')).toBe(42.5)
    expect(parseBrNumber('70000')).toBe(70000)
    expect(parseBrNumber('R$ 70.000')).toBe(70000)
    expect(parseBrNumber('1.234.567')).toBe(1234567)
    expect(parseBrNumber('0.500')).toBe(0.5)
    expect(parseBrNumber('42.5')).toBe(42.5)
  })
  test('lixo e vazio não viram número', () => {
    expect(parseBrNumber('70000abc')).toBeNull()
    expect(parseBrNumber('')).toBeNull()
    expect(parseBrNumber('abc')).toBeNull()
    // Antes: "1e3" virava 1000, "0x10" virava 16 e "1.234,56.78" virava 1234.5678.
    expect(parseBrNumber('1e3')).toBeNull()
    expect(parseBrNumber('0x10')).toBeNull()
    expect(parseBrNumber('1.234,56.78')).toBeNull()
    expect(parseBrNumber('42,50,10')).toBeNull()
    expect(parseBrNumber('+70.000')).toBe(70000)
  })
})

describe('alertTypeFrom', () => {
  test('aceita preço com e sem acento', () => {
    expect(alertTypeFrom('preço')).toBe('price')
    expect(alertTypeFrom('PRECO')).toBe('price')
    expect(alertTypeFrom('rsi')).toBe('rsi')
    expect(alertTypeFrom('sinal')).toBe('ml_signal')
    expect(alertTypeFrom('volume')).toBeNull()
  })
})
