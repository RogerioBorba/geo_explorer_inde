import { test, expect } from '@playwright/test';

const xml = '<WFS_Capabilities version="2.0.0" xmlns:xlink="http://www.w3.org/1999/xlink"><OperationsMetadata><Operation name="GetFeature"><Get xlink:href="https://wfs.example/ows"/><Parameter name="outputFormat"><Value>application/json</Value></Parameter></Operation></OperationsMetadata><FeatureTypeList><FeatureType><Name>dados:area</Name><Title>Área volumosa</Title></FeatureType></FeatureTypeList></WFS_Capabilities>';
const poligono = { type: 'Feature', id: 'area', properties: {}, geometry: { type: 'Polygon', coordinates: [[[-55, -18], [-49, -18], [-49, -12], [-55, -12], [-55, -18]]] } };

for (const modo of ['conhecido', 'recebido', 'tardio'] as const) test(`camada volumosa ${modo}: preserva desenho, estilo e fonte`, async ({ page }) => {
  if (modo === 'recebido') await page.setViewportSize({ width: 390, height: 844 });
  let liberarContagem!: () => void;
  const contagem = new Promise<void>(resolve => { liberarContagem = resolve; });
  let pedidos = 0;
  await page.route(/tile\.openstreetmap\.org/, route => route.abort());
  await page.route('**/api/inde/catalogos-servicos/ibge', route => route.fulfill({ json: [{ descricao: 'ANA', wfsGetCapabilities: 'https://wfs.example/ows?service=WFS&request=GetCapabilities' }] }));
  await page.route('https://wfs.example/**', async route => {
    const url = new URL(route.request().url());
    if (url.searchParams.get('RESULTTYPE') === 'hits') {
      if (modo === 'tardio') await contagem;
      return route.fulfill({ contentType: 'text/xml', body: `<FeatureCollection numberMatched="${modo === 'recebido' ? 'unknown' : '10000'}"/>` });
    }
    if (url.searchParams.get('REQUEST') !== 'GetFeature') return route.fulfill({ contentType: 'text/xml', body: xml });
    pedidos++;
    return route.fulfill({ json: { type: 'FeatureCollection', features: modo === 'tardio' ? [poligono] : [poligono, ...Array.from({ length: 9999 }, (_, index) => ({ type: 'Feature', id: `ponto.${index}`, properties: {}, geometry: { type: 'Point', coordinates: [-170, 80] } }))] } });
  });
  await page.goto('/visualizador/ol');
  await page.getByLabel('Instituição e serviço WFS').selectOption({ label: 'ANA' });
  await page.getByRole('button', { name: 'Listar feições', exact: true }).click();
  if (modo !== 'tardio') await expect(page.getByRole('heading', { name: modo === 'conhecido' ? 'Área volumosa (10.000 feições)' : 'Área volumosa (quantidade indisponível)' })).toBeVisible();
  await page.getByRole('button', { name: 'Adicionar Área volumosa ao mapa', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Camada Área volumosa carregada.' })).toBeAttached();
  if (modo === 'tardio') {
    liberarContagem();
    await expect(page.getByText('Área volumosa: o serviço retornou 1 de 10000 feições; a visualização está parcial.', { exact: true })).toBeVisible();
  }
  await page.getByRole('button', { name: 'Estilizar Área volumosa', exact: true }).click();
  await page.getByLabel('Cor da linha', { exact: true }).fill('#ff0000');
  await expect.poll(() => page.getByRole('region', { name: 'Mapa do Brasil', exact: true }).locator('canvas').evaluateAll(canvases => {
    let total = 0;
    for (const canvas of canvases) {
      const element = canvas as HTMLCanvasElement;
      const context = element.getContext('2d');
      if (!context) continue;
      const data = context.getImageData(0, 0, element.width, element.height).data;
      for (let index = 0; index < data.length; index += 4) if (data[index] > 200 && data[index + 1] < 80 && data[index + 2] < 80 && data[index + 3]) total++;
    }
    return total;
  })).toBeGreaterThan(0);
  expect(pedidos).toBe(1);
  await page.getByRole('button', { name: 'Remover Área volumosa do mapa', exact: true }).click();
  await expect(page.getByRole('article', { name: 'Camada selecionada Área volumosa', exact: true })).toHaveCount(0);
});
