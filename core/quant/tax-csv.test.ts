import { describe, expect, test } from 'bun:test'
import { parseTradesCsv } from './tax-csv.ts'

describe('CSV de operações para IR', () => {
  test('lê linhas no formato data;ticker;lado;qtd;preço com decimais pt-BR e sinônimos', () => {
    const { trades, errors } = parseTradesCsv(
      [
        'data;ticker;lado;qtd;preco;taxas;tipo',
        '2024-01-02;petr4;compra;100;38,50;5;acao',
        '2024-02-05;PETR4;venda;100;45,00;5,50',
        '2024-03-01;BOVA11;c;10;120,5;0;etf',
        '2024-03-01;HGLG11;V;20;150;1,25;fii',
      ].join('\n')
    )
    expect(errors).toEqual([])
    expect(trades).toEqual([
      { date: '2024-01-02', ticker: 'PETR4', side: 'buy', qty: 100, price: 38.5, fees: 5, kind: 'acao' },
      { date: '2024-02-05', ticker: 'PETR4', side: 'sell', qty: 100, price: 45, fees: 5.5, kind: 'acao' },
      { date: '2024-03-01', ticker: 'BOVA11', side: 'buy', qty: 10, price: 120.5, fees: 0, kind: 'etf' },
      { date: '2024-03-01', ticker: 'HGLG11', side: 'sell', qty: 20, price: 150, fees: 1.25, kind: 'fii' },
    ])
  })

  test('aceita tab, vírgula como separador, linhas em branco e comentários', () => {
    const { trades, errors } = parseTradesCsv(
      ['# minhas operações', '', '2024-01-02\tPETR4\tbuy\t100\t38.5', '2024-01-03,VALE3,sell,50,70.25,2.5,acao'].join('\n')
    )
    expect(errors).toEqual([])
    expect(trades).toHaveLength(2)
    expect(trades[0]).toMatchObject({ ticker: 'PETR4', qty: 100, price: 38.5, fees: 0, kind: 'acao' })
    expect(trades[1]).toMatchObject({ ticker: 'VALE3', side: 'sell', qty: 50, price: 70.25, fees: 2.5, kind: 'acao' })
  })

  test('interpreta milhar com ponto e decimal com vírgula, e grupos de milhar sem vírgula', () => {
    const { trades, errors } = parseTradesCsv(
      ['2024-01-02;PETR4;buy;1.000;1.234,56', '2024-01-03;PETR4;sell;500;1.250'].join('\n')
    )
    expect(errors).toEqual([])
    expect(trades[0]).toMatchObject({ qty: 1000, price: 1234.56 })
    expect(trades[1]).toMatchObject({ qty: 500, price: 1250 })
  })

  test('aponta a linha e o motivo de cada erro sem descartar as válidas', () => {
    const { trades, errors } = parseTradesCsv(
      [
        '2024-01-02;PETR4;buy;100;38,50',
        '2024-02-30;PETR4;buy;100;38,50',
        '2024-01-03;PETR4;hold;100;38,50',
        '2024-01-03;PETR4;buy;-5;38,50',
        '2024-01-03;PETR4;buy;5;abc',
        '2024-01-03;PETR4;buy;5;10;1;cripto',
        '2024-01-03;PETR4;buy;5',
        '2024-01-03;PETR4;buy;5;10;1;acao;extra',
      ].join('\n')
    )
    expect(trades).toHaveLength(1)
    expect(errors).toHaveLength(7)
    expect(errors[0]).toContain('Linha 2')
    expect(errors[0]).toContain('data inválida')
    expect(errors[1]).toContain('lado inválido')
    expect(errors[2]).toContain('quantidade')
    expect(errors[3]).toContain('preço')
    expect(errors[4]).toContain('tipo inválido')
    expect(errors[5]).toContain('Linha 7')
    expect(errors[6]).toContain('campos demais')
  })

  test('texto vazio ou só comentários devolve lista vazia sem erro', () => {
    expect(parseTradesCsv('')).toEqual({ trades: [], errors: [] })
    expect(parseTradesCsv('# nada\n\n')).toEqual({ trades: [], errors: [] })
  })
})
