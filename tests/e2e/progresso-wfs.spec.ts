import { test, expect, type Page } from '@playwright/test';

const capabilities = '<WFS_Capabilities version="2.0.0" xmlns:xlink="http://www.w3.org/1999/xlink"><OperationsMetadata><Operation name="GetFeature"><Get xlink:href="https://wfs.example/ows"/><Parameter name="outputFormat"><Value>application/json</Value></Parameter></Operation></OperationsMetadata><FeatureTypeList><FeatureType><Name>dados:pontos</Name><Title>Pontos</Title></FeatureType></FeatureTypeList></WFS_Capabilities>';

function pontos(inicio: number, quantidade: number, comId = true) {
  return Array.from({ length: quantidade }, (_, index) => ({ type: 'Feature', ...(comId ? { id: `pontos.${inicio + index}` } : {}), properties: { indice: inicio + index }, geometry: { type: 'Point', coordinates: [-52, -15] } }));
}
async function preparar(page: Page, responder: (inicio: number) => Promise<object>, total = '2500') {
  await page.route(/tile\.openstreetmap\.org/, route => route.abort());
  await page.route('**/api/inde/catalogos-servicos/ibge', route => route.fulfill({ json: [{ descricao: 'ANA', wfsGetCapabilities: 'https://wfs.example/ows?service=WFS&request=GetCapabilities' }] }));
  await page.route('https://wfs.example/**', async route => {
    const url = new URL(route.request().url());
    if (url.searchParams.get('RESULTTYPE') === 'hits') return route.fulfill({ contentType: 'text/xml', body: `<FeatureCollection numberMatched="${total}"/>` });
    if (url.searchParams.get('REQUEST') !== 'GetFeature') return route.fulfill({ contentType: 'text/xml', body: capabilities });
    return route.fulfill({ json: await responder(Number(url.searchParams.get('STARTINDEX') ?? 0)) });
  });
  await page.goto('/visualizador/ol');
  await page.getByLabel('Instituição e serviço WFS').selectOption({ label: 'ANA' });
  await page.getByRole('button', { name: 'Listar feições', exact: true }).click();
  await expect(page.getByRole('heading', { name: total === 'unknown' ? 'Pontos (quantidade indisponível)' : 'Pontos (2.500 feições)' })).toBeVisible();
  await page.getByRole('button', { name: 'Adicionar Pontos ao mapa', exact: true }).click();
}

test('lote repetido sem IDs e com metadado variável não produz 100% falso', async ({ page }) => {
  const indices: number[] = [];
  await preparar(page, async inicio => {
    indices.push(inicio);
    return { type: 'FeatureCollection', timeStamp: inicio, features: pontos(0, 1000, false) };
  });
  await expect(page.getByRole('status', { name: 'Carregamento de Pontos', exact: true })).toHaveCount(0);
  await expect(page.getByRole('progressbar', { name: 'Progresso de Pontos', exact: true })).toHaveAttribute('value', '40');
  await expect(page.getByText('Pontos: o serviço retornou 1000 de 2500 feições; a visualização está parcial.', { exact: true })).toBeVisible();
  expect(indices).toEqual([0, 1000]);
});

test('voltar pela Home reinicia a barra antes do primeiro lote da nova carga', async ({ page }) => {
  let liberarReinicio!: () => void;
  let liberarSegundo!: () => void;
  const reinicio = new Promise<void>(resolve => { liberarReinicio = resolve; });
  const segundo = new Promise<void>(resolve => { liberarSegundo = resolve; });
  let primeiras = 0;
  await preparar(page, async inicio => {
    if (inicio === 0 && ++primeiras > 1) await reinicio;
    if (inicio > 0) await segundo;
    return { type: 'FeatureCollection', features: pontos(inicio, Math.min(1000, 2500 - inicio)) };
  });
  const barra = page.getByRole('progressbar', { name: 'Progresso de Pontos', exact: true });
  await expect(barra).toHaveAttribute('value', '40');
  await page.getByRole('link', { name: 'Voltar para Home' }).click();
  await expect(page).toHaveURL(/\/$/);
  liberarSegundo();
  await page.getByRole('link', { name: 'Visualizador', exact: true }).click();
  await expect(barra).toHaveAttribute('value', '0');
  await page.getByRole('button', { name: 'Remover Pontos do mapa', exact: true }).click();
  liberarReinicio();
  await expect(barra).toHaveCount(0);
});

test('total desconhecido mantém barra indeterminada durante a espera', async ({ page }) => {
  let liberar!: () => void;
  const pendente = new Promise<void>(resolve => { liberar = resolve; });
  await preparar(page, async () => { await pendente; return { type: 'FeatureCollection', features: pontos(0, 1) }; }, 'unknown');
  const barra = page.getByRole('progressbar', { name: 'Progresso de Pontos', exact: true });
  await expect(barra).toHaveJSProperty('position', -1);
  liberar();
  await expect(page.getByRole('status', { name: 'Carregamento de Pontos', exact: true })).toHaveCount(0);
  await expect(barra).toHaveCount(0);
});

test('remover durante o segundo lote cancela as páginas seguintes', async ({ page }) => {
  let liberar!: () => void;
  const pendente = new Promise<void>(resolve => { liberar = resolve; });
  const indices: number[] = [];
  await preparar(page, async inicio => {
    indices.push(inicio);
    if (inicio > 0) await pendente;
    return { type: 'FeatureCollection', features: pontos(inicio, Math.min(1000, 2500 - inicio)) };
  });
  await expect(page.getByRole('progressbar', { name: 'Progresso de Pontos', exact: true })).toHaveAttribute('value', '40');
  await expect.poll(() => indices).toEqual([0, 1000]);
  await page.getByRole('button', { name: 'Remover Pontos do mapa', exact: true }).click();
  liberar();
  await expect(page.getByRole('progressbar', { name: 'Progresso de Pontos', exact: true })).toHaveCount(0);
  await expect(page.getByRole('alert')).toHaveCount(0);
  expect(indices).toEqual([0, 1000]);
});

test('percentual acompanha lotes efetivamente recebidos e termina em 100%', async ({ page }) => {
  let liberarSegundo!: () => void;
  let liberarTerceiro!: () => void;
  const segundo = new Promise<void>(resolve => { liberarSegundo = resolve; });
  const terceiro = new Promise<void>(resolve => { liberarTerceiro = resolve; });
  const indices: number[] = [];
  await page.route(/tile\.openstreetmap\.org/, route => route.abort());
  await page.route('**/api/inde/catalogos-servicos/ibge', route => route.fulfill({ json: [{ descricao: 'ANA', wfsGetCapabilities: 'https://wfs.example/ows?service=WFS&request=GetCapabilities' }] }));
  await page.route('https://wfs.example/**', async route => {
    const url = new URL(route.request().url());
    if (url.searchParams.get('RESULTTYPE') === 'hits') return route.fulfill({ contentType: 'text/xml', body: '<FeatureCollection numberMatched="2500"/>' });
    if (url.searchParams.get('REQUEST') !== 'GetFeature') return route.fulfill({ contentType: 'text/xml', body: capabilities });
    const inicio = Number(url.searchParams.get('STARTINDEX') ?? 0);
    indices.push(inicio);
    if (inicio === 1000) await segundo;
    if (inicio === 2000) await terceiro;
    const quantidade = Math.min(1000, 2500 - inicio);
    return route.fulfill({ json: { type: 'FeatureCollection', features: Array.from({ length: quantidade }, (_, index) => ({ type: 'Feature', id: `pontos.${inicio + index}`, properties: {}, geometry: { type: 'Point', coordinates: [-52, -15] } })) } });
  });
  await page.goto('/visualizador/ol');
  await page.getByLabel('Instituição e serviço WFS').selectOption({ label: 'ANA' });
  await page.getByRole('button', { name: 'Listar feições', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Pontos (2.500 feições)' })).toBeVisible();
  await page.getByRole('button', { name: 'Adicionar Pontos ao mapa', exact: true }).click();
  const barra = page.getByRole('progressbar', { name: 'Progresso de Pontos', exact: true });
  await expect(barra).toHaveAttribute('value', '40');
  liberarSegundo();
  await expect(barra).toHaveAttribute('value', '80');
  liberarTerceiro();
  await expect(barra).toHaveAttribute('value', '100');
  await expect(page.getByRole('status', { name: 'Carregamento de Pontos', exact: true })).toHaveCount(0);
  expect(indices).toEqual([0, 1000, 2000]);
});
