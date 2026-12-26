import { expect, test } from 'bun:test'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const VIEWS = join(import.meta.dir, '..', 'src', 'views')

// Regra zero: a tela descreve a leitura do modelo; quem decide comprar ou vender é a pessoa.
test('nenhuma tela mostra o sinal do modelo como ordem de compra ou venda', () => {
  const sources = [join(VIEWS, '..', 'ui', 'format.ts'), ...readdirSync(VIEWS).map(f => join(VIEWS, f))]
  const orders = sources.flatMap(file =>
    readFileSync(file, 'utf8')
      .split('\n')
      .filter(line => /['"“ ](comprar|vender|manter)\b/i.test(line) && !line.trimStart().startsWith('//'))
      .map(line => line.trim())
  )
  expect(orders).toEqual([])
})
