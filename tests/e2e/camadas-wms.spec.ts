import { test, expect } from '@playwright/test';

const xml = `<WMS_Capabilities version="1.3.0" xmlns:xlink="http://www.w3.org/1999/xlink"><Capability><Request><GetMap><Format>image/png</Format><DCPType><HTTP><Get><OnlineResource xlink:href="https://servicos.example/mapa"/></Get></HTTP></DCPType></GetMap></Request><Layer><Title>Dados</Title><CRS>EPSG:3857</CRS><Style><Name>padrao</Name><Title>Padrão</Title><LegendURL><Format>image/png</Format><OnlineResource xlink:href="https://servicos.example/legenda.png"/></LegendURL></Style><Layer><Name>municipios</Name><Title>Municípios</Title><MetadataURL type="TC211"><Format>text/html</Format><OnlineResource xlink:href="/metadados/municipios"/></MetadataURL></Layer><Layer><Name>rios</Name><Title>Rios</Title></Layer></Layer></Capability></WMS_Capabilities>`;
const xmlComLegenda = xml.replace('</GetMap></Request>', '</GetMap><GetLegendGraphic><Format>image/png</Format><DCPType><HTTP><Get><OnlineResource xlink:href="https://servicos.example/legenda"/></Get></HTTP></DCPType></GetLegendGraphic></Request>');
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j2ioAAAAASUVORK5CYII=', 'base64');

test.beforeEach(async ({ page }) => {
  await page.route(/https:\/\/(?:[a-z]\.)?tile\.openstreetmap\.org\/.*/, route => route.abort());
  await page.route('**/api/inde/catalogos-servicos/ibge', route => route.fulfill({ json: [
    { descricao: 'IBGE - CCAR', sigla: 'IBGE', wmsGetCapabilities: 'https://servicos.example/capabilities' },
    { descricao: 'IBGE - BDIA', sigla: 'IBGE', wmsGetCapabilities: 'https://servicos.example/outro' }
  ] }));
  await page.route('https://servicos.example/**', route => {
    const url = new URL(route.request().url());
    if (['getmap', 'getlegendgraphic'].includes(url.searchParams.get('REQUEST')?.toLowerCase() ?? '') || url.pathname.endsWith('.png')) return route.fulfill({ contentType: 'image/png', body: png });
    return route.fulfill({ contentType: 'text/xml', body: xmlComLegenda });
  });
});

test('URL manual consulta serviço fora da INDE e mantém sua origem ao adicionar camada', async ({ page }) => {
  const url = 'https://externo.example/ows?service=WMS&request=GetCapabilities';
  let consultas = 0;
  await page.route('https://externo.example/ows?**', route => {
    consultas++;
    return route.fulfill({ contentType: 'text/xml', body: xml.replace('https://servicos.example/mapa', 'https://externo.example/mapa') });
  });
  await page.route('https://externo.example/mapa?**', route => route.fulfill({ contentType: 'image/png', body: png }));
  await page.goto('/visualizador/ol');
  const campo = page.getByRole('textbox', { name: 'URL WMS GetCapabilities' });
  await page.getByLabel('Catálogo').selectOption({ label: 'IBGE - CCAR' });
  await expect(campo).toHaveValue('https://servicos.example/capabilities');
  await campo.fill(url);
  await expect(page.getByLabel('Catálogo')).toHaveValue('');
  expect(consultas).toBe(0);
  await page.getByRole('button', { name: 'Listar camadas', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Municípios', exact: true })).toBeVisible();
  expect(consultas).toBe(1);
  const getMap = page.waitForRequest(request => request.url().startsWith('https://externo.example/mapa?'));
  await page.getByRole('button', { name: 'Adicionar Municípios ao mapa', exact: true }).click();
  await getMap;
  const selecionadas = page.getByRole('region', { name: 'Camadas selecionadas', exact: true });
  await expect(selecionadas.getByText('Municípios', { exact: true })).toBeVisible();
  await expect(selecionadas).toContainText('Serviço externo — externo.example');
  await page.getByRole('button', { name: 'Limpar URL WMS', exact: true }).click();
  await expect(campo).toHaveValue('');
  await expect(page.getByRole('heading', { name: 'Municípios', exact: true })).toHaveCount(0);
  await expect(selecionadas.getByText('Municípios', { exact: true })).toBeVisible();
});

test('falha GetMap remove a camada selecionada e permite nova tentativa', async ({ page }) => {
  await page.route('https://servicos.example/mapa?**', route => route.fulfill({ status: 503, body: 'Indisponível' }));
  await page.goto('/visualizador/ol');
  await page.getByLabel('Catálogo').selectOption({ label: 'IBGE - CCAR' });
  await page.getByRole('button', { name: 'Listar camadas', exact: true }).click();
  await page.getByRole('button', { name: 'Adicionar Municípios ao mapa', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Área do mapa', exact: true })).toContainText('Não foi possível carregar Municípios no mapa.');
  await expect(page.getByRole('region', { name: 'Camadas selecionadas', exact: true }).getByText('Municípios', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Adicionar Municípios ao mapa', exact: true })).toBeEnabled();
  await expect(page.getByRole('region', { name: 'Área do mapa', exact: true }).getByRole('alert')).toHaveCount(0, { timeout: 3500 });
  await page.route('https://servicos.example/mapa?**', route => route.fulfill({ contentType: 'image/png', body: png }));
  await page.getByRole('button', { name: 'Adicionar Municípios ao mapa', exact: true }).click();
  await expect(page.getByText('Camada Municípios carregada.', { exact: true })).toHaveCount(1);
  await expect(page.getByRole('region', { name: 'Camadas selecionadas', exact: true }).getByText('Municípios', { exact: true })).toBeVisible();
});

test('legenda indisponível mantém seleção e remontagem reconstrói o mapa', async ({ page }) => {
  await page.route('https://servicos.example/legenda.png', route => route.fulfill({ status: 404, body: '' }));
  await page.goto('/visualizador/ol');
  await page.getByLabel('Catálogo').selectOption({ label: 'IBGE - CCAR' });
  await page.getByRole('button', { name: 'Listar camadas', exact: true }).click();
  await page.getByRole('button', { name: 'Adicionar Municípios ao mapa', exact: true }).click();
  await page.getByRole('button', { name: 'Legenda de Municípios', exact: true }).click();
  await expect(page.getByText('Não foi possível carregar a legenda.', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Voltar para Home', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Explore os dados geográficos do Brasil', exact: true })).toBeVisible();
  const getMap = page.waitForRequest(request => new URL(request.url()).searchParams.get('REQUEST') === 'GetMap');
  await page.getByRole('link', { name: 'Visualizador', exact: true }).click();
  await getMap;
  await expect(page.getByRole('region', { name: 'Camadas selecionadas', exact: true }).getByText('Municípios', { exact: true })).toBeVisible();
});

test('legenda das selecionadas usa transporte com proxy após falha de rede', async ({ page }) => {
  let chamadasProxy = 0;
  await page.route('https://servicos.example/legenda.png', route => route.abort('failed'));
  await page.route('**/api/get?**', route => {
    chamadasProxy++;
    return route.fulfill({ contentType: 'image/png', body: png });
  });
  await page.goto('/visualizador/ol');
  await page.getByLabel('Catálogo').selectOption({ label: 'IBGE - CCAR' });
  await page.getByRole('button', { name: 'Listar camadas', exact: true }).click();
  await page.getByRole('button', { name: 'Adicionar Municípios ao mapa', exact: true }).click();
  const selecionadas = page.getByRole('region', { name: 'Camadas selecionadas', exact: true });
  await selecionadas.getByRole('button', { name: 'Legenda de Municípios', exact: true }).click();
  await expect(selecionadas.getByRole('img', { name: 'Legenda de Municípios', exact: true })).toBeVisible();
  await expect(selecionadas.getByText('Não foi possível carregar a legenda.', { exact: true })).toHaveCount(0);
  expect(chamadasProxy).toBe(1);
});

test('mostra LegendURL anunciada quando GetLegendGraphic não consta nas operações', async ({ page }) => {
  const bndes = xml.replace('https://servicos.example/legenda.png', 'https://servicos.example/ows?service=WMS&amp;request=GetLegendGraphic&amp;format=image%2Fpng&amp;layer=municipios');
  await page.route('https://servicos.example/capabilities', route => route.fulfill({ contentType: 'text/xml', body: bndes }));
  await page.route('https://servicos.example/ows?**', route => route.fulfill({ contentType: 'image/png', body: png }));
  await page.goto('/visualizador/ol');
  await page.getByLabel('Catálogo').selectOption({ label: 'IBGE - CCAR' });
  await page.getByRole('button', { name: 'Listar camadas', exact: true }).click();
  await page.getByRole('button', { name: 'Adicionar Municípios ao mapa', exact: true }).click();
  const selecionadas = page.getByRole('region', { name: 'Camadas selecionadas', exact: true });
  const pedido = page.waitForRequest(request => request.url().startsWith('https://servicos.example/ows?'), { timeout: 5000 });
  await selecionadas.getByRole('button', { name: 'Legenda de Municípios', exact: true }).click();
  expect(new URL((await pedido).url()).searchParams.get('request')).toBe('GetLegendGraphic');
  await expect(selecionadas.getByText('Legenda do estilo Padrão', { exact: true })).toBeVisible();
  await expect(selecionadas.getByRole('img', { name: 'Legenda de Municípios', exact: true })).toBeVisible();
  await expect(selecionadas.getByText('Legenda não disponível.', { exact: true })).toHaveCount(0);
});

test('usa GetLegendGraphic anunciado no estilo da camada mesmo com operação geral disponível', async ({ page }) => {
  const nome = 'CGMAT:qg_2019_270_gradeestatistica500km_mar';
  const titulo = 'Grade estatística - 500km - 2019';
  const urlLegenda = `https://servicos.example/geoserverIBGE/CGMAT/ows?service=WMS&amp;version=1.3.0&amp;request=GetLegendGraphic&amp;format=image%2Fpng&amp;layer=${encodeURIComponent(nome)}`;
  const estilo = `<Style><Name>${nome}</Name><Title>${nome}</Title><LegendURL width="20" height="20"><Format>image/png</Format><OnlineResource xlink:href="${urlLegenda}"/></LegendURL></Style>`;
  const capabilities = xmlComLegenda.replace(/<Style>.*?<\/Style>/, '')
    .replace('<Layer><Name>municipios</Name><Title>Municípios</Title>', `<Layer><Name>${nome}</Name><Title>${titulo}</Title>${estilo}`);
  await page.route('https://servicos.example/capabilities', route => route.fulfill({ contentType: 'text/xml', body: capabilities }));
  await page.route('https://servicos.example/legenda?**', route => route.fulfill({ status: 404, body: '' }));
  await page.route('https://servicos.example/geoserverIBGE/CGMAT/ows?**', route => route.fulfill({ contentType: 'image/png', body: png }));
  await page.goto('/visualizador/ol');
  await page.getByLabel('Catálogo').selectOption({ label: 'IBGE - CCAR' });
  await page.getByRole('button', { name: 'Listar camadas', exact: true }).click();
  await page.getByRole('button', { name: `Adicionar ${titulo} ao mapa`, exact: true }).click();
  const selecionadas = page.getByRole('region', { name: 'Camadas selecionadas', exact: true });
  const pedido = page.waitForRequest(request => request.url().startsWith('https://servicos.example/geoserverIBGE/CGMAT/ows?'));
  await selecionadas.getByRole('button', { name: `Legenda de ${titulo}`, exact: true }).click();
  const url = new URL((await pedido).url());
  expect(url.searchParams.get('request')).toBe('GetLegendGraphic');
  expect(url.searchParams.get('layer')).toBe(nome);
  await expect(selecionadas.getByRole('img', { name: `Legenda de ${titulo}`, exact: true })).toBeVisible();
});

test('oferece escolha explícita quando vários estilos anunciam LegendURL', async ({ page }) => {
  const outroEstilo = '<Style><Name>alternativo</Name><Title>Alternativo</Title><LegendURL><Format>image/png</Format><OnlineResource xlink:href="https://servicos.example/outra.png"/></LegendURL></Style>';
  await page.route('https://servicos.example/capabilities', route => route.fulfill({ contentType: 'text/xml', body: xmlComLegenda.replace('<Title>Municípios</Title>', `<Title>Municípios</Title>${outroEstilo}`) }));
  await page.goto('/visualizador/ol');
  await page.getByLabel('Catálogo').selectOption({ label: 'IBGE - CCAR' });
  await page.getByRole('button', { name: 'Listar camadas', exact: true }).click();
  await page.getByRole('button', { name: 'Adicionar Municípios ao mapa', exact: true }).click();
  const selecionadas = page.getByRole('region', { name: 'Camadas selecionadas', exact: true });
  await selecionadas.getByRole('button', { name: 'Legenda de Municípios', exact: true }).click();
  const escolha = selecionadas.getByRole('combobox', { name: 'Estilo da legenda de Municípios', exact: true });
  await expect(escolha).toBeVisible();
  await expect(selecionadas.getByRole('img', { name: 'Legenda de Municípios', exact: true })).toHaveCount(0);
  await escolha.selectOption('alternativo');
  await expect(selecionadas.getByRole('img', { name: 'Legenda de Municípios', exact: true })).toBeVisible();
});

test('oferece metadados somente quando anunciados e resolve URL relativa', async ({ page }) => {
  await page.goto('/visualizador/ol');
  await page.getByLabel('Catálogo').selectOption({ label: 'IBGE - CCAR' });
  await page.getByRole('button', { name: 'Listar camadas', exact: true }).click();
  const metadataUrl = '/metadado?link=https%3A%2F%2Fservicos.example%2Fmetadados%2Fmunicipios';
  await expect(page.getByRole('link', { name: 'Metadados de Municípios', exact: true })).toHaveAttribute('href', metadataUrl);
  await expect(page.getByRole('link', { name: 'Metadados de Rios', exact: true })).toHaveCount(0);
});

test('abre o registro ISO na página de metadados e mantém acesso ao XML original', async ({ page }) => {
  const iso = `<gmd:MD_Metadata xmlns:gmd="http://www.isotc211.org/2005/gmd" xmlns:gco="http://www.isotc211.org/2005/gco"><gmd:fileIdentifier><gco:CharacterString>municipios-2026</gco:CharacterString></gmd:fileIdentifier><gmd:identificationInfo><gmd:MD_DataIdentification><gmd:citation><gmd:CI_Citation><gmd:title><gco:CharacterString>Municípios brasileiros</gco:CharacterString></gmd:title></gmd:CI_Citation></gmd:citation><gmd:abstract><gco:CharacterString>Limites municipais publicados pela instituição.</gco:CharacterString></gmd:abstract><gmd:descriptiveKeywords><gmd:MD_Keywords><gmd:keyword><gco:CharacterString>Limites administrativos</gco:CharacterString></gmd:keyword></gmd:MD_Keywords></gmd:descriptiveKeywords></gmd:MD_DataIdentification></gmd:identificationInfo></gmd:MD_Metadata>`;
  await page.context().route('https://servicos.example/metadados/municipios', route => route.fulfill({ contentType: 'application/xml', body: iso }));
  await page.goto('/visualizador/ol');
  await page.getByLabel('Catálogo').selectOption({ label: 'IBGE - CCAR' });
  await page.getByRole('button', { name: 'Listar camadas', exact: true }).click();
  const novaAba = page.waitForEvent('popup');
  await page.getByRole('link', { name: 'Metadados de Municípios', exact: true }).click();
  const metadados = await novaAba;
  await expect(metadados).toHaveURL(/\/metadado\?link=/);
  await expect(metadados.getByRole('heading', { name: 'Municípios brasileiros', exact: true })).toBeVisible();
  await expect(metadados.getByText('Limites municipais publicados pela instituição.', { exact: true })).toBeVisible();
  await expect(metadados.getByText('Limites administrativos', { exact: true })).toBeVisible();
  await expect(metadados.getByRole('link', { name: 'XML original', exact: true })).toHaveAttribute('href', 'https://servicos.example/metadados/municipios');
});

test('registro de metadados inválido informa a falha e preserva o endereço original', async ({ page }) => {
  await page.route('https://servicos.example/metadados/municipios', route => route.fulfill({ contentType: 'application/xml', body: '<gmd:MD_Metadata>' }));
  await page.goto('/metadado?link=https%3A%2F%2Fservicos.example%2Fmetadados%2Fmunicipios');
  await expect(page.getByRole('heading', { name: 'Não foi possível abrir o metadado', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Abrir XML original', exact: true })).toHaveAttribute('href', 'https://servicos.example/metadados/municipios');
});

test('adiciona ao mapa e selecionadas, preserva ao trocar catálogo e evita duplicatas', async ({ page }) => {
  await page.goto('/visualizador/ol');
  await page.getByLabel('Catálogo').selectOption({ label: 'IBGE - CCAR' });
  await page.getByRole('button', { name: 'Listar camadas', exact: true }).click();
  const getMap = page.waitForRequest(request => new URL(request.url()).searchParams.get('REQUEST') === 'GetMap');
  await page.getByRole('button', { name: 'Adicionar Municípios ao mapa', exact: true }).click();
  const request = new URL((await getMap).url());
  expect(request.pathname).toBe('/mapa');
  expect(request.searchParams.get('LAYERS')).toBe('municipios');
  expect(request.searchParams.get('CRS')).toBe('EPSG:3857');
  expect(request.searchParams.get('STYLES')).toBe('');
  const selecionadas = page.getByRole('region', { name: 'Camadas selecionadas', exact: true });
  await expect(selecionadas.getByText('Municípios', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Municípios já adicionada', exact: true })).toBeDisabled();
  await expect(page.getByRole('region', { name: 'Área do mapa', exact: true }).getByText('Camada Municípios carregada.', { exact: true })).toHaveCount(1);
  await page.getByLabel('Catálogo').selectOption({ label: 'IBGE - BDIA' });
  await expect(selecionadas.getByText('Municípios', { exact: true })).toBeVisible();
});

test('selecionadas oferecem metadados, legenda padrão e remoção sincronizada', async ({ page }) => {
  await page.route('https://servicos.example/capabilities', route => route.fulfill({ contentType: 'text/xml', body: xmlComLegenda.replace(/<LegendURL>.*?<\/LegendURL>/, '') }));
  await page.goto('/visualizador/ol');
  await page.getByLabel('Catálogo').selectOption({ label: 'IBGE - CCAR' });
  await page.getByRole('button', { name: 'Listar camadas', exact: true }).click();
  await page.getByRole('button', { name: 'Adicionar Municípios ao mapa', exact: true }).click();
  const selecionadas = page.getByRole('region', { name: 'Camadas selecionadas', exact: true });
  await expect(selecionadas.getByRole('link', { name: 'Metadados de Municípios', exact: true })).toHaveAttribute('href', '/metadado?link=https%3A%2F%2Fservicos.example%2Fmetadados%2Fmunicipios');
  const pedidoLegenda = page.waitForRequest(request => new URL(request.url()).searchParams.get('REQUEST') === 'GetLegendGraphic');
  await selecionadas.getByRole('button', { name: 'Legenda de Municípios', exact: true }).click();
  const legenda = selecionadas.getByRole('img', { name: 'Legenda de Municípios', exact: true });
  const legendaUrl = new URL((await pedidoLegenda).url());
  expect(legendaUrl.searchParams.get('REQUEST')).toBe('GetLegendGraphic');
  expect(legendaUrl.searchParams.has('STYLE')).toBe(false);
  await expect(legenda).toHaveAttribute('src', /^blob:/);
  await expect(legenda).toBeVisible();
  await selecionadas.getByRole('button', { name: 'Remover Municípios do mapa', exact: true }).click();
  await expect(selecionadas.getByText('Municípios', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Adicionar Municípios ao mapa', exact: true })).toBeEnabled();
  await expect(page.getByText('Camada Municípios carregada.', { exact: true })).toHaveCount(0);
});

test('WMS 1.1.1 usa SRS, aceita herança e mantém nomes iguais de serviços distintos', async ({ page }) => {
  const legacy = xml.replace('WMS_Capabilities', 'WMT_MS_Capabilities').replace('/WMS_Capabilities', '/WMT_MS_Capabilities').replace('1.3.0', '1.1.1').replace('<CRS>EPSG:3857</CRS>', '<SRS>EPSG:4326</SRS>');
  await page.route('https://servicos.example/capabilities', route => route.fulfill({ contentType: 'text/xml', body: legacy }));
  await page.goto('/visualizador/ol');
  await page.getByLabel('Catálogo').selectOption({ label: 'IBGE - CCAR' });
  await page.getByRole('button', { name: 'Listar camadas', exact: true }).click();
  const getMap = page.waitForRequest(request => new URL(request.url()).searchParams.get('VERSION') === '1.1.1');
  await page.getByRole('button', { name: 'Adicionar Municípios ao mapa', exact: true }).click();
  const url = new URL((await getMap).url());
  expect(url.searchParams.get('SRS')).toBe('EPSG:4326');
  expect(url.searchParams.has('CRS')).toBe(false);
  const bbox = url.searchParams.get('BBOX')!.split(',').map(Number);
  expect(bbox.every(Number.isFinite)).toBe(true); expect(bbox[0]).toBeLessThan(bbox[2]);
  await page.getByLabel('Catálogo').selectOption({ label: 'IBGE - BDIA' });
  await page.getByRole('button', { name: 'Listar camadas', exact: true }).click();
  await page.getByRole('button', { name: 'Adicionar Municípios ao mapa', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Camadas selecionadas', exact: true }).getByText('Municípios', { exact: true })).toHaveCount(2);
  await page.screenshot({ path: 'test-results/visualizador-desktop.png', fullPage: true });
});

test('ausência de legenda não impede inclusão e projeção incompatível informa motivo', async ({ page }) => {
  await page.route('https://servicos.example/capabilities', route => route.fulfill({ contentType: 'text/xml', body: xml.replace(/<Style>[\s\S]*?<\/Style>/, '') }));
  await page.goto('/visualizador/ol');
  await page.getByLabel('Catálogo').selectOption({ label: 'IBGE - CCAR' });
  await page.getByRole('button', { name: 'Listar camadas', exact: true }).click();
  await page.getByRole('button', { name: 'Adicionar Municípios ao mapa', exact: true }).click();
  await page.getByRole('button', { name: 'Legenda de Municípios', exact: true }).click();
  await expect(page.getByText('Legenda não disponível.', { exact: true })).toBeVisible();
  await page.route('https://servicos.example/outro', route => route.fulfill({ contentType: 'text/xml', body: xml.replace('EPSG:3857', 'EPSG:99999') }));
  await page.getByLabel('Catálogo').selectOption({ label: 'IBGE - BDIA' });
  await page.getByRole('button', { name: 'Listar camadas', exact: true }).click();
  await page.getByRole('button', { name: 'Adicionar Rios ao mapa', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('projeção compatível');
});

test('grupo com Name é adicionável e recolher painel preserva selecionadas', async ({ page }) => {
  const grouped = xml.replace('</MetadataURL></Layer>', '</MetadataURL><Layer><Name>distritos</Name><Title>Distritos</Title></Layer></Layer>');
  await page.route('https://servicos.example/capabilities', route => route.fulfill({ contentType: 'text/xml', body: grouped }));
  await page.goto('/visualizador/ol');
  await page.getByLabel('Catálogo').selectOption({ label: 'IBGE - CCAR' });
  await page.getByRole('button', { name: 'Listar camadas', exact: true }).click();
  await page.getByRole('button', { name: 'Adicionar Municípios ao mapa', exact: true }).click();
  await expect(page.getByText('Camada Municípios carregada.', { exact: true })).toHaveCount(1);
  await page.getByRole('button', { name: 'Municípios', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Distritos', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Esconder painel', exact: true }).click();
  await page.getByRole('button', { name: 'Mostrar painel', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Camadas selecionadas', exact: true }).getByText('Municípios', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'WMS — buscar camadas', exact: true }).click();
  await page.screenshot({ path: 'test-results/painel-selecionadas-desktop.png', fullPage: true });
  await page.getByRole('button', { name: 'Remover Municípios do mapa', exact: true }).click();
  await expect(page.getByText('Camada Municípios carregada.', { exact: true })).toHaveCount(0);
});

test('solicita o estilo padrão sem presumir o primeiro estilo anunciado', async ({ page }) => {
  const ownStyle = `<Style><Name>municipios-proprio</Name><Title>Municípios</Title><LegendURL><Format>image/png</Format><OnlineResource xlink:href="https://servicos.example/propria.png"/></LegendURL></Style>`;
  const capabilities = xml.replace('<Title>Municípios</Title>', `<Title>Municípios</Title>${ownStyle}`);
  await page.route('https://servicos.example/capabilities', route => route.fulfill({ contentType: 'text/xml', body: capabilities }));
  await page.goto('/visualizador/ol');
  await page.getByLabel('Catálogo').selectOption({ label: 'IBGE - CCAR' });
  await page.getByRole('button', { name: 'Listar camadas', exact: true }).click();
  const getMap = page.waitForRequest(request => new URL(request.url()).searchParams.get('REQUEST') === 'GetMap');
  await page.getByRole('button', { name: 'Adicionar Municípios ao mapa', exact: true }).click();
  expect(new URL((await getMap).url()).searchParams.get('STYLES')).toBe('');
  await page.getByRole('button', { name: 'Legenda de Municípios', exact: true }).click();
  await expect(page.getByRole('combobox', { name: 'Estilo da legenda de Municípios', exact: true })).toBeVisible();
  await expect(page.getByRole('img', { name: 'Legenda de Municípios', exact: true })).toHaveCount(0);
});
