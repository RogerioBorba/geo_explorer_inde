import { test, expect } from '@playwright/test';

test('compara navegação vetorial e imagem com geometrias determinísticas', async ({ page }, testInfo) => {
  await page.route(/tile\.openstreetmap\.org/, route => route.abort());
  await page.route('**/api/inde/catalogos-servicos/ibge', route => route.fulfill({ json: [] }));
  await page.goto('/visualizador/ol');
  await expect(page.getByRole('region', { name: 'Mapa do Brasil', exact: true })).toBeVisible();
  const medicoes = await page.evaluate(async () => {
    const principal = '/node_modules/ol/index.js';
    const camadas = '/node_modules/ol/layer.js';
    const fontes = '/node_modules/ol/source.js';
    const geometrias = '/node_modules/ol/geom.js';
    const estilos = '/node_modules/ol/style.js';
    const { Map, View, Feature } = await import(principal) as typeof import('ol/index.js');
    const { Vector: VectorLayer, VectorImage: VectorImageLayer } = await import(camadas) as typeof import('ol/layer.js');
    const { Vector: VectorSource } = await import(fontes) as typeof import('ol/source.js');
    const { LineString } = await import(geometrias) as typeof import('ol/geom.js');
    const { Style, Stroke } = await import(estilos) as typeof import('ol/style.js');
    const target = document.createElement('div');
    target.style.cssText = 'position:fixed;inset:0;z-index:9999;background:white';
    document.body.append(target);
    const resultados: { quantidade: number; renderizador: string; repeticao: number; quadros: number; fps: number; medianaMs: number; p95Ms: number }[] = [];
    try {
      for (const quantidade of [3000, 10000]) {
        const features = Array.from({ length: quantidade }, (_, index) => {
          const x = -7500000 + (index % 100) * 35000;
          const y = -3500000 + Math.floor(index / 100) * 35000;
          return new Feature(new LineString(Array.from({ length: 20 }, (_, ponto) => [x + ponto * 2000, y + Math.sin(ponto) * 12000])));
        });
        for (const [repeticao, renderizador] of ['vetor', 'imagem', 'imagem', 'vetor'].entries()) {
          const source = new VectorSource({ features });
          const style = new Style({ stroke: new Stroke({ color: '#3399cc', width: 2 }) });
          const layer = renderizador === 'imagem' ? new VectorImageLayer({ source, style, imageRatio: 1 }) : new VectorLayer({ source, style });
          const view = new View({ center: [-5800000, -1700000], zoom: 5 });
          const map = new Map({ target, layers: [layer], view, controls: [], interactions: [], pixelRatio: 1 });
          try {
            map.renderSync();
            await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
            const tempos: number[] = [];
            const inicio = performance.now();
            let anterior = inicio;
            map.on('postrender', () => {
              const agora = performance.now();
              tempos.push(agora - anterior);
              anterior = agora;
            });
            await new Promise<void>(resolve => view.animate(
              { center: [-5600000, -1500000], zoom: 5.5, duration: 900 },
              { center: [-5800000, -1700000], zoom: 5, duration: 900 },
              () => resolve()
            ));
            const duracao = performance.now() - inicio;
            const ordenados = tempos.filter(valor => valor > 0).sort((a, b) => a - b);
            resultados.push({ quantidade, renderizador, repeticao, quadros: tempos.length, fps: tempos.length * 1000 / duracao, medianaMs: ordenados[Math.floor(ordenados.length / 2)], p95Ms: ordenados[Math.floor((ordenados.length - 1) * 0.95)] });
          } finally {
            map.setTarget(undefined); map.dispose(); layer.dispose(); source.clear(true); source.dispose();
          }
        }
      }
    } finally { target.remove(); }
    return resultados;
  });
  expect(medicoes).toHaveLength(8);
  for (const medicao of medicoes) expect(medicao.quadros).toBeGreaterThan(1);
  console.log(JSON.stringify(medicoes));
  await testInfo.attach('medicoes-renderizacao.json', { body: JSON.stringify(medicoes, null, 2), contentType: 'application/json' });
});
