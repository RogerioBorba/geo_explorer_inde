import { test } from 'node:test';
import assert from 'node:assert/strict';
import VectorLayer from 'ol/layer/Vector.js';
import VectorImageLayer from 'ol/layer/VectorImage.js';
import VectorSource from 'ol/source/Vector.js';
import Style from 'ol/style/Style.js';
import Feature from 'ol/Feature.js';
import { criarCamadaVetorial } from '../src/lib/components/openlayers/map/renderizacaoVetorial.ts';

for (const quantidade of [undefined, 0, 2999, 3000, 10000]) {
  test(`escolhe renderizador por volume ${quantidade ?? 'desconhecido'} e preserva fonte e estilo`, () => {
    const source = new VectorSource();
    const style = new Style();
    const layer = criarCamadaVetorial(source, style, quantidade);
    try {
      if (quantidade !== undefined && quantidade >= 3000) {
        assert.ok(layer instanceof VectorImageLayer);
        assert.equal(layer.getImageRatio(), 1);
      } else assert.ok(layer instanceof VectorLayer);
      assert.strictEqual(layer.getSource(), source);
      assert.strictEqual(layer.getStyle(), style);
    } finally { layer.dispose(); source.dispose(); }
  });
}

test('volume efetivamente recebido seleciona imagem mesmo sem total anunciado', () => {
  const source = new VectorSource({ features: Array.from({ length: 3000 }, () => new Feature()) });
  const layer = criarCamadaVetorial(source, new Style());
  try {
    assert.ok(layer instanceof VectorImageLayer);
    assert.equal(layer.getSource()?.getFeatures().length, 3000);
  } finally { layer.dispose(); source.clear(true); source.dispose(); }
});
