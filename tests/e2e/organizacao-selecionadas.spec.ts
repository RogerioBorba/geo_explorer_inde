import { test, expect, type Page } from '@playwright/test';

const wms = '<WMS_Capabilities version="1.3.0" xmlns:xlink="http://www.w3.org/1999/xlink"><Capability><Request><GetMap><Format>image/png</Format><DCPType><HTTP><Get><OnlineResource xlink:href="https://camadas.example/mapa"/></Get></HTTP></DCPType></GetMap></Request><Layer><Title>Dados</Title><CRS>EPSG:3857</CRS><Layer><Name>vermelha</Name><Title>Vermelha</Title><Style><Name>padrao</Name><LegendURL><Format>image/png</Format><OnlineResource xlink:href="https://camadas.example/legenda"/></LegendURL></Style></Layer></Layer></Capability></WMS_Capabilities>';
const wfs = '<WFS_Capabilities version="2.0.0" xmlns:xlink="http://www.w3.org/1999/xlink"><OperationsMetadata><Operation name="GetFeature"><Get xlink:href="https://camadas.example/feicoes"/><Parameter name="outputFormat"><Value>application/json</Value></Parameter></Operation></OperationsMetadata><FeatureTypeList><FeatureType><Name>dados:azul</Name><Title>Azul</Title></FeatureType></FeatureTypeList></WFS_Capabilities>';
const imagem = (largura: string, altura: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="${largura}" height="${altura}"><rect width="100%" height="100%" fill="#ff0000"/></svg>`;

async function preparar(page: Page) {
  let pedidosFeicoes = 0;
  await page.route(/tile\.openstreetmap\.org/, route => route.abort());
  await page.route('**/api/inde/catalogos-servicos/ibge', route => route.fulfill({ json: [{ descricao: 'Teste', wmsGetCapabilities: 'https://camadas.example/wms', wfsGetCapabilities: 'https://camadas.example/wfs' }] }));
  await page.route('https://camadas.example/**', route => {
    const url = new URL(route.request().url());
    if (url.pathname === '/mapa' || url.pathname === '/legenda') return route.fulfill({ contentType: 'image/svg+xml', body: imagem(url.searchParams.get('WIDTH') ?? '256', url.searchParams.get('HEIGHT') ?? '256') });
    if (url.pathname === '/feicoes') {
      if (url.searchParams.get('RESULTTYPE') === 'hits') return route.fulfill({ contentType: 'text/xml', body: '<FeatureCollection numberMatched="1"/>' });
      pedidosFeicoes++;
      return route.fulfill({ json: { type: 'FeatureCollection', features: [{ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [[[-55, -18], [-49, -18], [-49, -12], [-55, -12], [-55, -18]]] } }] } });
    }
    return route.fulfill({ contentType: 'text/xml', body: url.pathname === '/wfs' ? wfs : wms });
  });
  await page.goto('/visualizador/ol');
  await page.getByLabel('Catálogo', { exact: true }).selectOption({ label: 'Teste' });
  await page.getByRole('button', { name: 'Listar camadas', exact: true }).click();
  await page.getByRole('button', { name: 'Adicionar Vermelha ao mapa', exact: true }).click();
  await page.getByLabel('Instituição e serviço WFS').selectOption({ label: 'Teste' });
  await page.getByRole('button', { name: 'Listar feições', exact: true }).click();
  await page.getByRole('button', { name: 'Adicionar Azul ao mapa', exact: true }).click();
  await expect(page.getByText('Camada Azul carregada.', { exact: false })).toBeAttached();
  return () => pedidosFeicoes;
}

for (const titulo of ['Vermelha', 'Azul']) test(`recolhe e reabre ${titulo} preservando os detalhes`, async ({ page }) => {
  if (titulo === 'Azul') await page.setViewportSize({ width: 390, height: 844 });
  await preparar(page);
  const selecionadas = page.getByRole('region', { name: 'Camadas selecionadas', exact: true });
  if (titulo === 'Vermelha') {
    await selecionadas.getByRole('button', { name: 'Legenda de Vermelha', exact: true }).click();
    await expect(selecionadas.getByRole('img', { name: 'Legenda de Vermelha', exact: true })).toBeVisible();
  } else {
    await selecionadas.getByRole('button', { name: 'Estilizar Azul', exact: true }).click();
    await selecionadas.getByLabel('Cor da linha', { exact: true }).fill('#00ff00');
  }
  const recolher = selecionadas.getByRole('button', { name: `Recolher ${titulo}`, exact: true });
  await recolher.focus();
  await page.keyboard.press('Enter');
  const expandir = selecionadas.getByRole('button', { name: `Expandir ${titulo}`, exact: true });
  await expect(expandir).toHaveAttribute('aria-expanded', 'false');
  await expect(selecionadas.getByRole('button', { name: titulo === 'Vermelha' ? 'Legenda de Vermelha' : 'Estilizar Azul', exact: true })).toBeHidden();
  await expect(selecionadas.getByRole('button', { name: `Remover ${titulo} do mapa`, exact: true })).toBeVisible();
  await expandir.click();
  if (titulo === 'Vermelha') await expect(selecionadas.getByRole('img', { name: 'Legenda de Vermelha', exact: true })).toBeVisible();
  else await expect(selecionadas.getByLabel('Cor da linha', { exact: true })).toHaveValue('#00ff00');
  await selecionadas.getByRole('button', { name: `Recolher ${titulo}`, exact: true }).click();
  await selecionadas.getByRole('button', { name: `Remover ${titulo} do mapa`, exact: true }).click();
  await expect(selecionadas.getByRole('button', { name: `Expandir ${titulo}`, exact: true })).toHaveCount(0);
});

async function azulNoCentro(page: Page) {
  return page.getByRole('region', { name: 'Mapa do Brasil', exact: true }).evaluate(element => {
    const area = element.getBoundingClientRect();
    const x = area.left + area.width / 2;
    const y = area.top + area.height / 2;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1;
    const context = canvas.getContext('2d')!;
    // O renderizador usa imagens para WMS e canvas para vetores.
    for (const layer of element.querySelectorAll<HTMLCanvasElement | HTMLImageElement>('canvas, img')) {
      const rect = layer.getBoundingClientRect();
      const largura = layer instanceof HTMLImageElement ? layer.naturalWidth : layer.width;
      const altura = layer instanceof HTMLImageElement ? layer.naturalHeight : layer.height;
      context.drawImage(layer, (x - rect.left) * largura / rect.width, (y - rect.top) * altura / rect.height, 1, 1, 0, 0, 1, 1);
    }
    return context.getImageData(0, 0, 1, 1).data[2];
  });
}

test('ordena WMS e WFS na lista e no mapa sem novo GetFeature e preserva ao retornar', async ({ page }) => {
  const pedidos = await preparar(page);
  const selecionadas = page.getByRole('region', { name: 'Camadas selecionadas', exact: true });
  await selecionadas.getByRole('button', { name: 'Estilizar Azul', exact: true }).click();
  await selecionadas.getByLabel('Cor do preenchimento', { exact: true }).fill('#0000ff');
  await expect(selecionadas.getByRole('button', { name: 'Mover Vermelha para cima', exact: true })).toBeDisabled();
  await expect(selecionadas.getByRole('button', { name: 'Mover Azul para baixo', exact: true })).toBeDisabled();
  await expect.poll(() => azulNoCentro(page)).toBe(0);
  await selecionadas.getByRole('button', { name: 'Recolher Azul', exact: true }).click();
  const subir = selecionadas.getByRole('button', { name: 'Mover Azul para cima', exact: true });
  await subir.focus();
  await page.keyboard.press('Enter');
  await expect(selecionadas.getByRole('article').first()).toHaveAccessibleName('Camada selecionada Azul');
  await expect(selecionadas.getByRole('button', { name: 'Expandir Azul', exact: true })).toBeVisible();
  await expect.poll(() => azulNoCentro(page)).toBeGreaterThan(40);
  expect(pedidos()).toBe(1);
  await page.getByRole('link', { name: 'Voltar para Home', exact: true }).click();
  await page.getByRole('link', { name: 'Visualizador', exact: true }).click();
  await expect(selecionadas.getByRole('article').first()).toHaveAccessibleName('Camada selecionada Azul');
  await expect.poll(() => azulNoCentro(page)).toBeGreaterThan(40);
  await selecionadas.getByRole('button', { name: 'Mover Azul para baixo', exact: true }).click();
  await expect(selecionadas.getByRole('article').first()).toHaveAccessibleName('Camada selecionada Vermelha');
  await expect.poll(() => azulNoCentro(page)).toBe(0);
});
