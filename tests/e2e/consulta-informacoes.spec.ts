import { test, expect, type Page } from '@playwright/test';

function capabilities(formato = 'application/json', queryable = true, version = '1.3.0') {
  return `<WMS_Capabilities version="${version}" xmlns:xlink="http://www.w3.org/1999/xlink"><Capability><Request><GetMap><Format>image/png</Format><DCPType><HTTP><Get><OnlineResource xlink:href="https://consulta.example/mapa"/></Get></HTTP></DCPType></GetMap><GetFeatureInfo><Format>${formato}</Format><DCPType><HTTP><Get><OnlineResource xlink:href="https://consulta.example/info"/></Get></HTTP></DCPType></GetFeatureInfo></Request><Layer queryable="${queryable ? 1 : 0}"><Title>Grupo</Title><CRS>EPSG:4326</CRS><Layer><Name>dados:area</Name><Title>Área WMS</Title></Layer></Layer></Capability></WMS_Capabilities>`;
}
const wfs = '<WFS_Capabilities version="2.0.0" xmlns:xlink="http://www.w3.org/1999/xlink"><OperationsMetadata><Operation name="GetFeature"><Get xlink:href="https://consulta.example/feicoes"/><Parameter name="outputFormat"><Value>application/json</Value></Parameter></Operation></OperationsMetadata><FeatureTypeList><FeatureType><Name>dados:locais</Name><Title>Locais WFS</Title></FeatureType></FeatureTypeList></WFS_Capabilities>';
type Resposta = { body?: string; contentType?: string; status?: number };

async function preparar(page: Page, opcoes: { formato?: string; queryable?: boolean; version?: string; responder?: (url: URL) => Promise<Resposta>; vetor?: boolean; volumosa?: boolean } = {}) {
  let consultas = 0;
  let downloads = 0;
  const urls: URL[] = [];
  await page.route(/tile\.openstreetmap\.org/, route => route.abort());
  await page.route('**/api/inde/catalogos-servicos/ibge', route => route.fulfill({ json: [{ descricao: 'Instituição teste', wmsGetCapabilities: 'https://consulta.example/wms', wfsGetCapabilities: 'https://consulta.example/wfs' }] }));
  await page.route('https://consulta.example/**', async route => {
    const url = new URL(route.request().url());
    if (url.pathname === '/mapa') return route.fulfill({ contentType: 'image/svg+xml', body: `<svg xmlns="http://www.w3.org/2000/svg" width="${url.searchParams.get('WIDTH')}" height="${url.searchParams.get('HEIGHT')}"><rect width="100%" height="100%" fill="lightblue"/></svg>` });
    if (url.pathname === '/info') {
      consultas++; urls.push(url);
      return route.fulfill(opcoes.responder ? await opcoes.responder(url) : { contentType: 'application/json', body: '{"type":"FeatureCollection","features":[{"id":"area.1","properties":{"nome":"Área consultada","total":0},"geometry":null}]}' });
    }
    if (url.pathname === '/feicoes') {
      if (url.searchParams.get('RESULTTYPE') === 'hits') return route.fulfill({ contentType: 'text/xml', body: `<FeatureCollection numberMatched="${opcoes.volumosa ? 3000 : 3}"/>` });
      downloads++;
      return route.fulfill({ json: { type: 'FeatureCollection', features: [
        { type: 'Feature', id: 'poligono.1', properties: { nome: 'Polígono local', seguro: '<img src=x onerror="window.injetado=1">' }, geometry: { type: 'Polygon', coordinates: [[[-60,-22],[-44,-22],[-44,-8],[-60,-8],[-60,-22]]] } },
        { type: 'Feature', id: 'ponto.1', properties: { nome: 'Ponto local' }, geometry: { type: 'Point', coordinates: [-52,-15] } },
        { type: 'Feature', id: 'linha.1', properties: { nome: 'Linha local' }, geometry: { type: 'LineString', coordinates: [[-60,-15],[-44,-15]] } }
      ] } });
    }
    return route.fulfill({ contentType: 'text/xml', body: url.pathname === '/wfs' ? wfs : capabilities(opcoes.formato, opcoes.queryable, opcoes.version) });
  });
  await page.goto('/visualizador/ol');
  await page.getByLabel('Catálogo', { exact: true }).selectOption({ label: 'Instituição teste' });
  await page.getByRole('button', { name: 'Listar camadas', exact: true }).click();
  await page.getByRole('button', { name: 'Adicionar Área WMS ao mapa', exact: true }).click();
  if (opcoes.vetor) {
    await page.getByLabel('Instituição e serviço WFS').selectOption({ label: 'Instituição teste' });
    await page.getByRole('button', { name: 'Listar feições', exact: true }).click();
    await page.getByRole('button', { name: 'Adicionar Locais WFS ao mapa', exact: true }).click();
    await expect(page.getByText('Camada Locais WFS carregada.', { exact: false })).toBeAttached();
  }
  await page.getByRole('button', { name: 'Esconder painel', exact: true }).click();
  return { consultas: () => consultas, downloads: () => downloads, urls };
}
async function clicar(page: Page, x?: number) {
  const mapa = page.getByRole('region', { name: 'Mapa do Brasil', exact: true });
  const area = await mapa.boundingBox();
  await mapa.click({ position: { x: x ?? area!.width / 2, y: area!.height / 2 } });
}
const painel = (page: Page) => page.getByRole('region', { name: 'Informações do ponto', exact: true });

for (const version of ['1.1.1', '1.3.0']) test(`modo de informação WMS ${version}: herança, endpoint, formato e resultados`, async ({ page }) => {
  const pedidos = await preparar(page, { version });
  await clicar(page);
  // OpenLayers aguarda 250 ms para distinguir singleclick de doubleclick.
  await page.waitForTimeout(300);
  expect(pedidos.consultas()).toBe(0);
  const botao = page.getByRole('button', { name: 'Consultar informações', exact: true });
  await botao.focus(); await page.keyboard.press('Enter');
  await expect(botao).toHaveAttribute('aria-pressed', 'true');
  await clicar(page);
  await expect(painel(page).getByText('Área consultada', { exact: true })).toBeVisible();
  expect(pedidos.urls[0].searchParams.get('INFO_FORMAT')).toBe('application/json');
  expect(pedidos.urls[0].searchParams.get(version === '1.3.0' ? 'CRS' : 'SRS')).toBe('EPSG:4326');
  await painel(page).getByRole('button', { name: 'Fechar informações' }).click();
  await expect(botao).toHaveAttribute('aria-pressed', 'false');
  await expect(painel(page)).toHaveCount(0);
});

for (const volumosa of [false, true]) test(`WFS consulta local de geometrias sobrepostas, volumosa=${volumosa}`, async ({ page }, testInfo) => {
  const pedidos = await preparar(page, { vetor: true, volumosa });
  const antes = pedidos.downloads();
  await page.getByRole('button', { name: 'Consultar informações', exact: true }).click();
  await clicar(page);
  for (const nome of ['Polígono local', 'Ponto local', 'Linha local']) await expect(painel(page).getByText(nome, { exact: true })).toBeVisible();
  const tabela = painel(page).getByRole('table', { name: 'Atributos de Locais WFS', exact: true });
  await expect(tabela.getByRole('columnheader')).toHaveText(['Feição', 'Identificador', 'nome', 'seguro']);
  await expect(tabela.locator('tbody tr')).toHaveCount(3);
  await expect(tabela.locator('tbody tr').first().locator('th, td')).toHaveText(['1', 'ponto.1', 'Ponto local', '—']);
  await expect(painel(page).getByText('geometry', { exact: true })).toHaveCount(0);
  await expect(painel(page).locator('img')).toHaveCount(0);
  expect(await page.evaluate(() => Object.hasOwn(window, 'injetado'))).toBe(false);
  expect(pedidos.downloads()).toBe(antes);
  if (!volumosa) await page.screenshot({ path: testInfo.outputPath('consulta-desktop.png') });
});

for (const [formato, body, esperado] of [
  ['text/html', '<table><tr><th>nome</th><td>HTML seguro</td></tr></table><script>window.injetado=1</script>', 'HTML seguro'],
  ['text/html', '<!DOCTYPE html><html><body><table><tr><th>nome</th><th>total</th></tr><tr><td>Documento HTML</td><td>3</td></tr><tr><td>Segundo registro</td><td>0</td></tr></table><script>window.injetado=1</script></body></html>', 'Documento HTML'],
  ['application/vnd.ogc.gml', '<FeatureCollection xmlns:gml="http://www.opengis.net/gml"><gml:featureMember><area fid="a.1"><nome>Rio XML</nome><shape><gml:Point><gml:pos>0 0</gml:pos></gml:Point></shape></area></gml:featureMember></FeatureCollection>', 'Rio XML'],
  ['text/plain', 'nome = Texto simples', 'nome = Texto simples'],
  ['application/json', '{"type":"FeatureCollection","features":[]}', 'Nenhuma feição encontrada neste ponto.'],
  ['application/json', '{invalido', 'Não foi possível consultar esta camada.'],
  ['text/xml', '<ServiceExceptionReport><ServiceException>Falha</ServiceException></ServiceExceptionReport>', 'Não foi possível consultar esta camada.']
]) test(`resposta ${formato}: ${esperado}`, async ({ page }) => {
  await preparar(page, { formato, responder: async () => ({ contentType: formato, body }) });
  await page.getByRole('button', { name: 'Consultar informações', exact: true }).click(); await clicar(page);
  await expect(painel(page).getByText(esperado, { exact: true })).toBeVisible();
  if (esperado === 'Documento HTML') {
    const tabela = painel(page).getByRole('table', { name: 'Atributos de Área WMS', exact: true });
    await expect(tabela.getByRole('columnheader')).toHaveText(['Feição', 'nome', 'total']);
    await expect(tabela.locator('tbody tr').last().locator('th, td')).toHaveText(['2', 'Segundo registro', '0']);
  }
  expect(await page.evaluate(() => Object.hasOwn(window, 'injetado'))).toBe(false);
});

test('camada não consultável informa limitação sem emitir GetFeatureInfo', async ({ page }) => {
  const pedidos = await preparar(page, { queryable: false });
  await page.getByRole('button', { name: 'Consultar informações', exact: true }).click(); await clicar(page);
  await expect(painel(page).getByText('Esta camada não oferece consulta WMS em formato compatível.')).toBeVisible();
  expect(pedidos.consultas()).toBe(0);
});

test('novo clique e desativação descartam resposta pendente; erro HTTP preserva seleção', async ({ page }) => {
  let liberar!: () => void;
  const pendente = new Promise<void>(resolve => { liberar = resolve; });
  let numero = 0;
  await preparar(page, { responder: async () => { if (++numero === 1) { await pendente; return { contentType: 'text/plain', body: 'Antiga' }; } return { status: 503, body: 'erro' }; } });
  const botao = page.getByRole('button', { name: 'Consultar informações', exact: true });
  await botao.click(); await clicar(page);
  await expect(painel(page).getByText('Consultando…', { exact: true })).toBeVisible();
  await clicar(page, 80);
  await expect(painel(page).getByText('Não foi possível consultar esta camada.', { exact: true })).toBeVisible();
  liberar();
  await expect(painel(page).getByText('Antiga', { exact: true })).toHaveCount(0);
  await botao.click(); await expect(painel(page)).toHaveCount(0);
  await page.getByRole('button', { name: 'Mostrar painel', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Remover Área WMS do mapa', exact: true })).toBeVisible();
});

test('consulta funciona em celular e pode ser desativada durante pedido pendente', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  let liberar!: () => void;
  const pendente = new Promise<void>(resolve => { liberar = resolve; });
  await preparar(page, { responder: async () => { await pendente; return { body: 'Tardia', contentType: 'text/plain' }; } });
  const botao = page.getByRole('button', { name: 'Consultar informações', exact: true });
  await botao.click(); await clicar(page);
  await expect(painel(page)).toBeVisible();
  const caixa = await painel(page).boundingBox(); expect(caixa!.width).toBeLessThanOrEqual(390);
  await botao.click(); liberar();
  await expect(painel(page)).toHaveCount(0);
});

test('remoção de camada cancela consulta pendente e limpa seus resultados', async ({ page }) => {
  let liberar!: () => void;
  const pendente = new Promise<void>(resolve => { liberar = resolve; });
  await preparar(page, { responder: async () => { await pendente; return { body: 'Removida', contentType: 'text/plain' }; } });
  await page.getByRole('button', { name: 'Consultar informações', exact: true }).click(); await clicar(page);
  await expect(painel(page).getByText('Consultando…', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Mostrar painel', exact: true }).click();
  await page.getByRole('button', { name: 'Remover Área WMS do mapa', exact: true }).click();
  liberar();
  await expect(painel(page)).toHaveCount(0);
});

test('timeout da consulta informa falha sem remover a camada', async ({ page }) => {
  let liberar!: () => void;
  const pendente = new Promise<void>(resolve => { liberar = resolve; });
  await preparar(page, { responder: async () => { await pendente; return { body: 'Tardia', contentType: 'text/plain' }; } });
  await page.clock.install();
  await page.getByRole('button', { name: 'Consultar informações', exact: true }).click(); await clicar(page);
  await expect(painel(page).getByText('Consultando…', { exact: true })).toBeVisible();
  await page.clock.fastForward(21000);
  await expect(painel(page).getByText('Não foi possível consultar esta camada.', { exact: true })).toBeVisible();
  liberar();
  await page.getByRole('button', { name: 'Mostrar painel', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Remover Área WMS do mapa', exact: true })).toBeVisible();
});

test('atributos em celular mantêm o painel dentro da tela e WFS vazio é localizado', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await preparar(page, { vetor: true });
  await page.getByRole('button', { name: 'Consultar informações', exact: true }).click(); await clicar(page);
  await expect(painel(page).getByText('Polígono local', { exact: true })).toBeVisible();
  const caixa = await painel(page).boundingBox(); expect(caixa!.x).toBeGreaterThanOrEqual(0); expect(caixa!.x + caixa!.width).toBeLessThanOrEqual(320);
  const tabela = painel(page).getByRole('table', { name: 'Atributos de Locais WFS', exact: true });
  await expect(tabela.getByRole('columnheader')).toHaveText(['Feição', 'Identificador', 'nome', 'seguro']);
  const rolagem = painel(page).getByRole('region', { name: 'Tabela de atributos de Locais WFS', exact: true });
  expect(await rolagem.evaluate(element => element.scrollWidth > element.clientWidth)).toBe(true);
  await expect(rolagem).toHaveAttribute('tabindex', '0');
  await rolagem.focus();
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => rolagem.evaluate(element => element.scrollLeft)).toBeGreaterThan(0);
  expect(await painel(page).evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('consulta-celular.png') });
  await painel(page).getByRole('button', { name: 'Fechar informações' }).click();
  await page.getByRole('button', { name: 'Consultar informações', exact: true }).click();
  await clicar(page, 10);
  await expect(painel(page).getByRole('region', { name: 'Informações de Locais WFS', exact: true }).getByText('Nenhuma feição encontrada neste ponto.', { exact: true })).toBeVisible();
});
