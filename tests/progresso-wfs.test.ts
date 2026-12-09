import { test } from 'node:test';
import assert from 'node:assert/strict';
import { percentualFeicoes } from '../src/lib/components/openlayers/selectLayers/progresso.ts';
import { urlGetFeature } from '../src/lib/ogc/wfs/descoberta.ts';

test('percentual usa feições recebidas, trata total desconhecido, zero e contagem desatualizada', () => {
  assert.equal(percentualFeicoes(1000, 2500, true), 40);
  assert.equal(percentualFeicoes(2000, 2500, true), 80);
  assert.equal(percentualFeicoes(2500, 2500, false), 100);
  assert.equal(percentualFeicoes(1, 3, true), 33);
  assert.equal(percentualFeicoes(100, undefined, true), undefined);
  assert.equal(percentualFeicoes(0, 0, true), 0);
  assert.equal(percentualFeicoes(0, 0, false), 100);
  assert.equal(percentualFeicoes(20, 10, false), 100);
  assert.equal(percentualFeicoes(0, -1, true), undefined);
});

test('paginação só usa COUNT e STARTINDEX em GetFeature WFS 2', () => {
  const config = { version: '2.0.0', endpoint: 'https://dados.example/ows' };
  const url = new URL(urlGetFeature(config, 'dados:pontos', false, { inicio: 1000, limite: 1000 }));
  assert.equal(url.searchParams.get('COUNT'), '1000');
  assert.equal(url.searchParams.get('STARTINDEX'), '1000');
  assert.equal(url.searchParams.get('TYPENAMES'), 'dados:pontos');
  for (const hits of [false, true]) {
    const antiga = new URL(urlGetFeature({ ...config, version: '1.1.0' }, 'dados:pontos', hits, { inicio: 1000, limite: 1000 }));
    assert.equal(antiga.searchParams.has('STARTINDEX'), false);
  }
  const hits = new URL(urlGetFeature(config, 'dados:pontos', true, { inicio: 1000, limite: 1000 }));
  assert.equal(hits.searchParams.has('COUNT'), false);
});
