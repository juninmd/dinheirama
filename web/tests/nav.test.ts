import { expect, test } from 'bun:test'
import { MOBILE_PRIMARY, NAV } from '../src/nav'

// Cinco colunas em 360 px dão ~70 px para cada rótulo de 12 px: mais de uma palavra quebra a linha.
test('rótulos da barra inferior cabem em uma linha no celular', () => {
  const labels = MOBILE_PRIMARY.map(id => NAV.find(n => n.id === id)).map(n => n?.short ?? n?.label ?? '')
  expect(labels).toEqual(['Início', 'Analisar', 'Radar', 'Pesquisa'])
  for (const label of labels) expect(label).toMatch(/^\S{1,9}$/)
})
