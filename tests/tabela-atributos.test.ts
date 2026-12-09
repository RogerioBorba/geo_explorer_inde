import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tabelaAtributos } from '../src/lib/components/openlayers/map/tabelaAtributos.ts';

test('agrupa atributos em colunas e alinha feições com campos diferentes ou fora de ordem', () => {
  assert.deepEqual(tabelaAtributos([
    [{ nome: 'nome', valor: 'Rio' }, { nome: 'total', valor: '0' }],
    [{ nome: 'total', valor: '2' }, { nome: 'nome', valor: 'Lago' }, { nome: 'UF', valor: 'GO' }],
    []
  ]), { colunas: ['nome', 'total', 'UF'], linhas: [['Rio', '0', '—'], ['Lago', '2', 'GO'], ['—', '—', '—']] });
});

test('preserva campos com nomes repetidos e valores vazios sem perder atributos', () => {
  assert.deepEqual(tabelaAtributos([
    [{ nome: 'id', valor: '1' }, { nome: 'id', valor: 'a' }],
    [{ nome: 'id', valor: '' }]
  ]), { colunas: ['id', 'id'], linhas: [['1', 'a'], ['', '—']] });
  assert.deepEqual(tabelaAtributos([]), { colunas: [], linhas: [] });
  assert.deepEqual(tabelaAtributos([[]]), { colunas: [], linhas: [[]] });
});
