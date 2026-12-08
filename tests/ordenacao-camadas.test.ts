import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reordenarCamadas } from '../src/lib/shared/openlayers/ordenacao.ts';

test('move um item entre protocolos sem alterar os itens nem a lista original', () => {
  const wms = { id: 'WMS:a', type: 'WMS' };
  const wfs = { id: 'WFS:b', type: 'WFS' };
  const outra = { id: 'WMS:c', type: 'WMS' };
  const original = [wms, wfs, outra];
  const subida = reordenarCamadas(original, wfs.id, -1);
  assert.deepEqual(subida, [wfs, wms, outra]);
  assert.deepEqual(original, [wms, wfs, outra]);
  assert.equal(subida[0], wfs);
  assert.deepEqual(reordenarCamadas(subida, wfs.id, 1), original);
});

test('limites e ID ausente preservam a mesma lista', () => {
  const original = [{ id: 'a' }, { id: 'b' }];
  assert.equal(reordenarCamadas(original, 'a', -1), original);
  assert.equal(reordenarCamadas(original, 'b', 1), original);
  assert.equal(reordenarCamadas(original, 'ausente', 1), original);
  const vazia: { id: string }[] = [];
  assert.equal(reordenarCamadas(vazia, 'a', -1), vazia);
});
