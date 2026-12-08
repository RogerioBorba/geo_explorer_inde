import { test, expect, type Page } from '@playwright/test';

const capabilities = '<WFS_Capabilities version="2.0.0" xmlns:xlink="http://www.w3.org/1999/xlink"><OperationsMetadata><Operation name="GetFeature"><Get xlink:href="https://wfs.example/ows"/><Parameter name="outputFormat"><Value>application/json</Value></Parameter></Operation></OperationsMetadata><FeatureTypeList><FeatureType><Name>dados:area</Name><Title>Área de teste</Title></FeatureType></FeatureTypeList></WFS_Capabilities>';
const collection = { type: 'FeatureCollection', features: [{ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [[[-55, -18], [-49, -18], [-49, -12], [-55, -12], [-55, -18]]] } }] };

test('avisa visualização parcial quando a contagem chega depois das geometrias', async ({ page }) => {
  let liberar!: () => void;
  const pendente = new Promise<void>(resolve => { liberar = resolve; });
  await page.route(/tile\.openstreetmap\.org/, route => route.abort());
  await page.route('**/api/inde/catalogos-servicos/ibge', route => route.fulfill({ json: [{ descricao: 'ANA', wfsGetCapabilities: 'https://wfs.example/ows?service=WFS&request=GetCapabilities' }] }));
  await page.route('https://wfs.example/**', async route => {
    const url = new URL(route.request().url());
    if (url.searchParams.get('RESULTTYPE') === 'hits') {
      await pendente;
      return route.fulfill({ contentType: 'text/xml', body: '<FeatureCollection numberMatched="1000"/>' });
    }
    if (url.searchParams.get('REQUEST') === 'GetFeature') return route.fulfill({ json: collection });
    return route.fulfill({ contentType: 'text/xml', body: capabilities });
  });
  await page.goto('/visualizador/ol');
  await page.getByLabel('Instituição e serviço WFS').selectOption({ label: 'ANA' });
  await page.getByRole('button', { name: 'Listar feições', exact: true }).click();
  await page.getByRole('button', { name: 'Adicionar Área de teste ao mapa', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Camada Área de teste carregada.' })).toBeAttached();
  await expect(page.getByText(/a visualização está parcial/)).toHaveCount(0);
  liberar();
  await expect(page.getByRole('heading', { name: 'Área de teste (1.000 feições)' })).toBeVisible();
  await expect(page.getByText('Área de teste: o serviço retornou 1 de 1000 feições; a visualização está parcial.', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Remover Área de teste do mapa', exact: true }).click();
  await expect(page.getByText(/a visualização está parcial/)).toHaveCount(0);
});

async function preparar(page: Page, resposta: () => Promise<{ status?: number; json?: unknown; body?: string }>) {
  await page.route(/tile\.openstreetmap\.org/, route => route.abort());
  await page.route('**/api/inde/catalogos-servicos/ibge', route => route.fulfill({ json: [{ descricao: 'ANA', wfsGetCapabilities: 'https://wfs.example/ows?service=WFS&request=GetCapabilities' }] }));
  await page.route('https://wfs.example/**', async route => {
    const url = new URL(route.request().url());
    if (url.searchParams.get('RESULTTYPE') === 'hits') return route.fulfill({ contentType: 'text/xml', body: '<FeatureCollection numberMatched="1"/>' });
    if (url.searchParams.get('REQUEST') === 'GetFeature') return route.fulfill(await resposta());
    return route.fulfill({ contentType: 'text/xml', body: capabilities });
  });
  await page.goto('/visualizador/ol');
  await page.getByLabel('Instituição e serviço WFS').selectOption({ label: 'ANA' });
  await page.getByRole('button', { name: 'Listar feições', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Área de teste (1 feições)' })).toBeVisible();
}

test('inclusão indica carregamento até receber as geometrias', async ({ page }) => {
  let liberar!: () => void;
  const pendente = new Promise<void>(resolve => { liberar = resolve; });
  await preparar(page, async () => { await pendente; return { json: collection }; });
  await page.getByRole('button', { name: 'Adicionar Área de teste ao mapa', exact: true }).click();
  const status = page.getByRole('status', { name: 'Carregamento de Área de teste', exact: true });
  await expect(status).toBeVisible();
  await expect(status).toHaveText('Carregando feições…');
  liberar();
  await expect(status).toHaveCount(0);
  await expect(page.getByRole('status').filter({ hasText: 'Camada Área de teste carregada.' })).toBeAttached();
});

for (const remover of [false, true]) test(remover ? 'remoção cancela carregamento sem aviso de falha' : 'falha encerra carregamento e permite nova tentativa', async ({ page }) => {
  let liberar!: () => void;
  const pendente = new Promise<void>(resolve => { liberar = resolve; });
  await preparar(page, async () => { await pendente; return { status: 503, body: 'Indisponível' }; });
  await page.getByRole('button', { name: 'Adicionar Área de teste ao mapa', exact: true }).click();
  const status = page.getByRole('status', { name: 'Carregamento de Área de teste', exact: true });
  await expect(status).toBeVisible();
  if (remover) await page.getByRole('button', { name: 'Remover Área de teste do mapa', exact: true }).click();
  liberar();
  await expect(status).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Adicionar Área de teste ao mapa', exact: true })).toBeEnabled();
  if (remover) await expect(page.getByRole('alert')).toHaveCount(0);
  else await expect(page.getByRole('alert')).toContainText('Não foi possível carregar Área de teste no mapa.');
});

async function pixels(page: Page, cor: 'vermelho' | 'verde') {
  return page.getByRole('region', { name: 'Mapa do Brasil', exact: true }).locator('canvas').evaluateAll((canvases, cor) => {
    let total = 0;
    for (const canvas of canvases) {
      const context = (canvas as HTMLCanvasElement).getContext('2d');
      if (!context) continue;
      const data = context.getImageData(0, 0, (canvas as HTMLCanvasElement).width, (canvas as HTMLCanvasElement).height).data;
      for (let index = 0; index < data.length; index += 4) {
        if (data[index + 3] > 0 && (cor === 'vermelho' ? data[index] > 200 && data[index + 1] < 80 && data[index + 2] < 80 : data[index + 1] > 200 && data[index] < 80 && data[index + 2] < 80)) total++;
      }
    }
    return total;
  }, cor);
}

test('estiliza linha e preenchimento sem novo GetFeature e mantém escolhas ao retornar', async ({ page }) => {
  let pedidos = 0;
  await preparar(page, async () => { pedidos++; return { json: collection }; });
  await page.getByRole('button', { name: 'Adicionar Área de teste ao mapa', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Camada Área de teste carregada.' })).toBeAttached();
  await page.getByRole('button', { name: 'Estilizar Área de teste', exact: true }).click();
  await page.getByLabel('Cor da linha', { exact: true }).fill('#ff0000');
  await expect.poll(() => pixels(page, 'vermelho')).toBeGreaterThan(0);
  const continua = await pixels(page, 'vermelho');
  await page.getByLabel('Tipo de linha', { exact: true }).selectOption('tracejada');
  await expect.poll(() => pixels(page, 'vermelho')).toBeLessThan(continua);
  await page.getByLabel('Cor do preenchimento', { exact: true }).fill('#00ff00');
  await expect.poll(() => pixels(page, 'verde')).toBeGreaterThan(0);
  await page.getByLabel('Preencher geometria', { exact: true }).uncheck();
  await expect.poll(() => pixels(page, 'verde')).toBe(0);
  expect(pedidos).toBe(1);
  await page.getByRole('link', { name: 'Voltar para Home' }).click();
  await page.getByRole('link', { name: 'Visualizador', exact: true }).click();
  await page.getByRole('button', { name: 'Estilizar Área de teste', exact: true }).click();
  await expect(page.getByLabel('Cor da linha', { exact: true })).toHaveValue('#ff0000');
  await expect(page.getByLabel('Tipo de linha', { exact: true })).toHaveValue('tracejada');
  await expect(page.getByLabel('Preencher geometria', { exact: true })).not.toBeChecked();
});
