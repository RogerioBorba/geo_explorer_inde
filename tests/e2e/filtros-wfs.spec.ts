import { test, expect, type Page } from '@playwright/test';

const esquema = '<xs:schema xmlns:xs="http://www.w3.org/2001/XMLSchema" xmlns:d="https://example.org/dados" xmlns:gml="http://www.opengis.net/gml/3.2" targetNamespace="https://example.org/dados" elementFormDefault="qualified"><xs:element name="rios" type="d:riosType"/><xs:complexType name="riosType"><xs:complexContent><xs:extension base="gml:AbstractFeatureType"><xs:sequence><xs:element name="geom" type="gml:MultiSurfacePropertyType"/><xs:element name="nome" type="xs:string"/><xs:element name="populacao" type="xs:long"/><xs:element name="data" type="xs:date"/></xs:sequence></xs:extension></xs:complexContent></xs:complexType></xs:schema>';

for (const modo of ['bbox', 'atributos', 'espacial', 'desconhecido', 'pendente']) test(`filtros WFS ${modo} limitam carga e preservam consulta`, async ({ page }, testInfo) => {
  if (modo === 'espacial') await page.setViewportSize({ width: 390, height: 844 });
  let liberarHits!: () => void;
  const hitsPendente = new Promise<void>(resolve => { liberarHits = resolve; });
  const pedidos: URL[] = [];
  await page.route(/tile\.openstreetmap\.org/, r => r.abort());
  await page.route('**/api/inde/catalogos-servicos/ibge', r => r.fulfill({ json: [{ descricao: 'ANA', wfsGetCapabilities: 'https://wfs.example/ows' }] }));
  await page.route('https://wfs.example/**', async r => {
    const u = new URL(r.request().url());
    if (u.searchParams.get('REQUEST') === 'DescribeFeatureType') return r.fulfill({ contentType: 'text/xml', body: esquema });
    if (u.searchParams.get('RESULTTYPE') === 'hits') {
      if (modo === 'pendente') await hitsPendente;
      return r.fulfill({ contentType: 'text/xml', body: `<FeatureCollection numberMatched="${modo === 'desconhecido' ? 'unknown' : '3000'}"/>` });
    }
    if (u.searchParams.get('REQUEST') === 'GetFeature') {
      pedidos.push(u);
      const inicio = Number(u.searchParams.get('STARTINDEX') ?? 0);
      return r.fulfill({ json: { type: 'FeatureCollection', features: Array.from({ length: Number(u.searchParams.get('COUNT')) }, (_, i) => ({ type: 'Feature', id: inicio+i, geometry: { type: 'Point', coordinates: [-47, -15] }, properties: {} })) } });
    }
    return r.fulfill({ contentType: 'text/xml', body: '<wfs:WFS_Capabilities xmlns:wfs="http://www.opengis.net/wfs/2.0" xmlns:o="http://www.opengis.net/ows/1.1" xmlns:fes="http://www.opengis.net/fes/2.0" xmlns:xlink="http://www.w3.org/1999/xlink" version="2.0.0"><o:Operation name="GetFeature"><o:Get xlink:href="https://wfs.example/ows"/><o:Parameter name="outputFormat"><o:Value>application/json</o:Value></o:Parameter></o:Operation><o:Operation name="DescribeFeatureType"><o:Get xlink:href="https://wfs.example/schema"/></o:Operation><wfs:FeatureType><wfs:Name>rios</wfs:Name><wfs:Title>Rios</wfs:Title></wfs:FeatureType><fes:Filter_Capabilities><fes:ComparisonOperators><fes:ComparisonOperator name="PropertyIsEqualTo"/><fes:ComparisonOperator name="PropertyIsGreaterThan"/><fes:ComparisonOperator name="PropertyIsLike"/></fes:ComparisonOperators><fes:SpatialOperators><fes:SpatialOperator name="Intersects"/><fes:SpatialOperator name="Within"/></fes:SpatialOperators></fes:Filter_Capabilities></wfs:WFS_Capabilities>' });
  });
  await page.goto('/visualizador/ol');
  await page.getByLabel('Instituição e serviço WFS').selectOption({ label: 'ANA' });
  await page.getByRole('button', { name: 'Listar feições', exact: true }).click();
  await page.getByRole('button', { name: 'Filtrar Rios', exact: true }).click();
  const tela = page.getByRole('dialog', { name: 'Filtros de Rios' });
  await expect(tela).toBeVisible();
  await tela.getByLabel('Limite de feições (count)').fill('1500');
  if (modo === 'bbox') {
    await tela.getByRole('tab', { name: 'Retângulo envolvente', exact: true }).click();
    await tela.getByLabel('Retângulo (bbox)').fill('-50,-20,-40,-10');
  } else if (modo !== 'desconhecido' && modo !== 'pendente') {
    if (modo === 'atributos') {
      await tela.getByRole('tab', { name: 'Atributos', exact: true }).click();
      await tela.getByRole('combobox', { name: 'Campo', exact: true }).selectOption({ label: 'nome' });
      await tela.getByLabel('Valor', { exact: true }).fill('Rio & Sul');
      await tela.getByRole('tab', { name: 'Retângulo envolvente', exact: true }).click();
      await tela.getByRole('tab', { name: 'Atributos', exact: true }).click();
      await expect(tela.getByLabel('Valor', { exact: true })).toHaveValue('Rio & Sul');
    } else {
      await tela.getByRole('tab', { name: 'Relação espacial', exact: true }).click();
      await tela.getByLabel('Propriedade geométrica').selectOption({ label: 'geom' });
      await tela.getByRole('combobox', { name: 'Relação espacial', exact: true }).selectOption('Intersects');
      await tela.getByRole('button', { name: 'Desenhar retângulo', exact: true }).click();
      const mapa = tela.getByRole('region', { name: 'Mapa do filtro', exact: true });
      await expect(mapa.locator('canvas').first()).toBeVisible();
      await mapa.scrollIntoViewIfNeeded();
      const box = (await mapa.boundingBox())!;
      await page.mouse.click(box.x + box.width * 0.35, box.y + box.height * 0.35);
      await page.mouse.move(box.x + box.width * 0.65, box.y + box.height * 0.65);
      await page.mouse.click(box.x + box.width * 0.65, box.y + box.height * 0.65);
      await expect(tela.getByRole('status').filter({ hasText: 'Geometria desenhada' })).toBeVisible();
    }
  }
  if (modo === 'bbox' || modo === 'espacial') await page.screenshot({ path: testInfo.outputPath(`filtros-${modo}.png`) });
  await tela.getByRole('button', { name: 'Salvar filtros', exact: true }).click();
  expect(pedidos).toHaveLength(0);
  await page.getByRole('button', { name: 'Adicionar Rios ao mapa', exact: true }).click();
  if (modo === 'pendente') {
    await expect(page.getByRole('status', { name: 'Contando feições selecionadas de Rios' })).toBeVisible();
    liberarHits();
    await expect(page.getByRole('region', { name: 'Camadas selecionadas', exact: true })).toContainText('Rios (1.500 feições)');
  }
  await expect.poll(() => pedidos.length).toBe(2);
  expect(pedidos.map(u => u.searchParams.get('COUNT'))).toEqual(['1000','500']);
  expect(pedidos[1].searchParams.get('STARTINDEX')).toBe('1000');
  if (modo === 'bbox') expect(pedidos[1].searchParams.get('BBOX')).toBe('-50,-20,-40,-10,urn:ogc:def:crs:OGC::CRS84');
  else if (modo === 'atributos') expect(pedidos[1].searchParams.get('FILTER')).toContain('Rio &amp; Sul');
  else if (modo === 'espacial') expect(pedidos[1].searchParams.get('FILTER')).toContain('fes:Intersects');
  else expect(pedidos[1].searchParams.has('FILTER')).toBe(false);
  await expect(page.getByRole('region', { name: 'Camadas selecionadas', exact: true })).toContainText('1.500');
  await page.getByRole('button', { name: 'Remover Rios do mapa', exact: true }).click();
  await page.getByRole('button', { name: 'Filtrar Rios', exact: true }).click();
  await expect(tela.getByLabel('Limite de feições (count)')).toHaveValue('1500');
  await tela.getByRole('button', { name: 'Limpar filtros', exact: true }).click();
  await tela.getByRole('button', { name: 'Cancelar', exact: true }).click();
  await page.getByRole('button', { name: 'Filtrar Rios', exact: true }).click();
  await expect(tela.getByLabel('Limite de feições (count)')).toHaveValue('1500');
  await tela.getByRole('button', { name: 'Limpar filtros', exact: true }).click();
  await tela.getByRole('button', { name: 'Salvar filtros', exact: true }).click();
  await expect(page.getByText('Filtros ativos')).toHaveCount(0);
});

const capacidadesVisuais = '<WFS_Capabilities version="2.0.0" xmlns:o="http://www.opengis.net/ows/1.1" xmlns:fes="http://www.opengis.net/fes/2.0" xmlns:xlink="http://www.w3.org/1999/xlink"><o:Operation name="GetFeature"><o:Get xlink:href="https://wfs.example/ows"/><o:Parameter name="outputFormat"><o:Value>application/json</o:Value></o:Parameter></o:Operation><o:Operation name="DescribeFeatureType"><o:Get xlink:href="https://wfs.example/schema"/></o:Operation><FeatureType><Name>rios</Name><Title>Rios</Title></FeatureType><fes:Filter_Capabilities><fes:ComparisonOperator name="PropertyIsEqualTo"/><fes:ComparisonOperator name="PropertyIsGreaterThan"/><fes:ComparisonOperator name="PropertyIsLike"/><fes:SpatialOperator name="Intersects"/><fes:SpatialOperator name="Within"/></fes:Filter_Capabilities></WFS_Capabilities>';

async function abrirFormulario(page: Page, responderEsquema: (tentativa: number) => Promise<string> = async () => esquema) {
  let tentativas = 0;
  const consultas: URL[] = [];
  await page.route(/tile\.openstreetmap\.org/, r => r.abort());
  await page.route('**/api/inde/catalogos-servicos/ibge', r => r.fulfill({ json: [{ descricao: 'ANA', wfsGetCapabilities: 'https://wfs.example/ows' }] }));
  await page.route('https://wfs.example/**', async r => {
    const u = new URL(r.request().url());
    if (u.searchParams.get('REQUEST') === 'DescribeFeatureType') {
      consultas.push(u);
      return r.fulfill({ contentType: 'text/xml', body: await responderEsquema(++tentativas) }).catch(() => {});
    }
    if (u.searchParams.get('RESULTTYPE') === 'hits') return r.fulfill({ contentType: 'text/xml', body: '<FeatureCollection numberMatched="0"/>' });
    return r.fulfill({ contentType: 'text/xml', body: capacidadesVisuais });
  });
  await page.goto('/visualizador/ol');
  await page.getByLabel('Instituição e serviço WFS').selectOption({ label: 'ANA' });
  await page.getByRole('button', { name: 'Listar feições', exact: true }).click();
  await page.getByRole('button', { name: 'Filtrar Rios', exact: true }).click();
  return { tela: page.getByRole('dialog', { name: 'Filtros de Rios' }), consultas };
}

test('esquema inválido permite desenhar BBOX, repetir leitura e validar tipos', async ({ page }) => {
  const { tela, consultas } = await abrirFormulario(page, async tentativa => tentativa === 1 ? '<xs:schema' : esquema);
  await expect(tela.getByRole('alert')).toContainText('esquema');
  await tela.getByRole('button', { name: 'Desenhar retângulo', exact: true }).click();
  const mapa = tela.getByRole('region', { name: 'Mapa do filtro', exact: true });
  await mapa.scrollIntoViewIfNeeded();
  const area = (await mapa.boundingBox())!;
  await page.mouse.click(area.x + area.width * 0.4, area.y + area.height * 0.4);
  await page.mouse.move(area.x + area.width * 0.6, area.y + area.height * 0.6);
  await page.mouse.click(area.x + area.width * 0.6, area.y + area.height * 0.6);
  await expect(tela.getByLabel('Retângulo (bbox)')).not.toHaveValue('');
  const coordenadas = (await tela.getByLabel('Retângulo (bbox)').inputValue()).split(',').map(Number);
  expect(coordenadas).toHaveLength(4);
  expect(coordenadas[0]).toBeLessThan(-54); expect(coordenadas[2]).toBeGreaterThan(-54);
  expect(coordenadas[1]).toBeLessThan(-15); expect(coordenadas[3]).toBeGreaterThan(-15);
  await tela.getByRole('button', { name: 'Tentar consultar atributos novamente' }).click();
  await tela.getByRole('tab', { name: 'Atributos', exact: true }).click();
  await tela.getByRole('combobox', { name: 'Campo', exact: true }).selectOption({ label: 'populacao' });
  await expect(tela.getByRole('combobox', { name: 'Operador', exact: true }).locator('option')).toHaveText(['Escolha um operador', 'Igual a', 'Maior que']);
  await tela.getByRole('textbox', { name: 'Valor', exact: true }).fill('1.5');
  await tela.getByRole('button', { name: 'Salvar filtros', exact: true }).click();
  await expect(tela.getByRole('alert')).toContainText('inteiro');
  await tela.getByRole('textbox', { name: 'Valor', exact: true }).fill('1000');
  await tela.getByRole('tab', { name: 'Retângulo envolvente', exact: true }).click();
  await tela.getByRole('button', { name: 'Salvar filtros', exact: true }).click();
  await page.getByRole('button', { name: 'Filtrar Rios', exact: true }).click();
  await expect(tela.getByLabel('Retângulo (bbox)')).not.toHaveValue('');
  expect(consultas[0].pathname).toBe('/schema');
  expect(consultas[0].searchParams.get('TYPENAMES')).toBe('rios');
});

test('salvar sem condição preserva rascunhos e abas funcionam por teclado', async ({ page }) => {
  const { tela } = await abrirFormulario(page);
  await tela.getByRole('tab', { name: 'Retângulo envolvente', exact: true }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(tela.getByRole('tab', { name: 'Atributos', exact: true })).toBeFocused();
  await tela.getByRole('combobox', { name: 'Campo', exact: true }).selectOption({ label: 'nome' });
  await tela.getByRole('textbox', { name: 'Valor', exact: true }).fill('Rascunho');
  await tela.getByLabel('Aplicar condição da aba ativa').uncheck();
  await tela.getByRole('button', { name: 'Salvar filtros', exact: true }).click();
  await expect(page.getByText('Filtros ativos')).toHaveCount(0);
  await page.getByRole('button', { name: 'Filtrar Rios', exact: true }).click();
  await expect(tela.getByRole('textbox', { name: 'Valor', exact: true })).toHaveValue('Rascunho');
  await expect(tela.getByLabel('Aplicar condição da aba ativa')).not.toBeChecked();
});

test('fechar durante leitura do esquema descarta a resposta antiga', async ({ page }) => {
  let liberar!: () => void;
  const pendente = new Promise<string>(resolve => { liberar = () => resolve('<schema/>'); });
  const { tela, consultas } = await abrirFormulario(page, async tentativa => tentativa === 1 ? pendente : esquema);
  await expect(tela.getByRole('status').filter({ hasText: 'Consultando atributos' })).toBeVisible();
  await tela.getByRole('button', { name: 'Cancelar', exact: true }).click();
  await page.getByRole('button', { name: 'Filtrar Rios', exact: true }).click();
  await tela.getByRole('tab', { name: 'Atributos', exact: true }).click();
  await tela.getByRole('combobox', { name: 'Campo', exact: true }).selectOption({ label: 'nome' });
  liberar();
  await expect(tela.getByRole('alert')).toHaveCount(0);
  await expect(tela.getByRole('combobox', { name: 'Campo', exact: true })).toHaveValue('d:nome');
  expect(consultas).toHaveLength(2);
});

for (const caso of [
  { nome: 'tipo simples local', xml: esquema.replace('type="xs:string"', 'type="d:Nome"').replace('</xs:schema>', '<xs:simpleType name="Nome"><xs:restriction base="xs:string"/></xs:simpleType></xs:schema>'), valido: true },
  { nome: 'outro FeatureType', xml: esquema.replace('name="rios"', 'name="outro"'), valido: false },
  { nome: 'referência circular', xml: esquema.replace('base="gml:AbstractFeatureType"', 'base="d:riosType"'), valido: false }
]) test(`DescribeFeatureType: ${caso.nome}`, async ({ page }) => {
  const { tela } = await abrirFormulario(page, async () => caso.xml);
  if (caso.valido) {
    await tela.getByRole('tab', { name: 'Atributos', exact: true }).click();
    await tela.getByRole('combobox', { name: 'Campo', exact: true }).selectOption({ label: 'nome' });
  } else {
    await expect(tela.getByRole('alert')).toContainText('esquema');
    await expect(tela.getByLabel('Retângulo (bbox)')).toBeEnabled();
  }
});

test('salvar e limpar filtro recalculam a quantidade antes da inclusão', async ({ page }) => {
  const { tela } = await abrirFormulario(page);
  await expect(page.getByRole('heading', { name: 'Rios (0 feições)' })).toBeVisible();
  const contagens: URL[] = [];
  await page.route('https://wfs.example/ows?**', r => {
    const url = new URL(r.request().url());
    if (url.searchParams.get('RESULTTYPE') !== 'hits') return r.fulfill({ json: { type: 'FeatureCollection', features: [] } });
    contagens.push(url);
    return r.fulfill({ contentType: 'text/xml', body: `<FeatureCollection numberMatched="${url.searchParams.has('BBOX') ? '25' : '3000'}"/>` });
  });
  await tela.getByLabel('Limite de feições (count)').fill('10');
  await tela.getByRole('tab', { name: 'Retângulo envolvente', exact: true }).click();
  await tela.getByLabel('Retângulo (bbox)').fill('-50,-20,-40,-10');
  await tela.getByRole('button', { name: 'Salvar filtros', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Rios (10 feições)', exact: true })).toBeVisible();
  expect(contagens).toHaveLength(1);
  expect(contagens[0].searchParams.get('BBOX')).toContain('-50,-20,-40,-10');
  await page.getByRole('button', { name: 'Adicionar Rios ao mapa', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Camadas selecionadas', exact: true })).toContainText('Rios (10 feições)');
  expect(contagens).toHaveLength(1);
  await page.getByRole('button', { name: 'Remover Rios do mapa', exact: true }).click();
  await page.getByRole('button', { name: 'Filtrar Rios', exact: true }).click();
  await tela.getByRole('button', { name: 'Limpar filtros', exact: true }).click();
  await tela.getByRole('button', { name: 'Salvar filtros', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Rios (3.000 feições)', exact: true })).toBeVisible();
  expect(contagens).toHaveLength(2);
  expect(contagens[1].searchParams.has('BBOX')).toBe(false);
});

for (const largura of [1280, 320]) test(`incluir com filtro mantém a largura do título durante espera (${largura}px)`, async ({ page }, testInfo) => {
  await page.setViewportSize({ width: largura, height: 900 });
  const { tela } = await abrirFormulario(page);
  let contagens = 0;
  let liberar!: () => void;
  const pendente = new Promise<void>(resolve => { liberar = resolve; });
  await page.route('https://wfs.example/ows?**', async r => {
    const u = new URL(r.request().url());
    if (u.searchParams.get('RESULTTYPE') === 'hits') {
      contagens++;
      await pendente;
      return r.fulfill({ contentType: 'text/xml', body: '<FeatureCollection numberMatched="3"/>' }).catch(() => {});
    }
    if (u.searchParams.get('REQUEST') === 'GetFeature') return r.fulfill({ json: { type: 'FeatureCollection', features: [] } });
    return r.fallback();
  });
  await tela.getByRole('tab', { name: 'Retângulo envolvente', exact: true }).click();
  await tela.getByLabel('Retângulo (bbox)').fill('-50,-20,-40,-10');
  await tela.getByRole('button', { name: 'Salvar filtros', exact: true }).click();
  const titulo = page.getByRole('heading', { name: /^Rios \(/ });
  const antes = (await titulo.boundingBox())!;
  await page.getByRole('button', { name: 'Adicionar Rios ao mapa', exact: true }).click();
  await expect.poll(() => contagens).toBeGreaterThan(0);
  const durante = (await titulo.boundingBox())!;
  await page.screenshot({ path: testInfo.outputPath(`inclusao-pendente-${largura}.png`) });
  expect(Math.abs(durante.width - antes.width)).toBeLessThan(2);
  expect(durante.width).toBeGreaterThan(100);
  liberar();
  await expect(page.getByRole('region', { name: 'Camadas selecionadas', exact: true })).toContainText('Rios (3 feições)');
  expect(contagens).toBe(1);
});

test('resposta de contagem substituída não sobrescreve o filtro atual', async ({ page }) => {
  const { tela } = await abrirFormulario(page);
  let liberar!: () => void;
  const primeira = new Promise<void>(resolve => { liberar = resolve; });
  let tentativas = 0;
  await page.route('https://wfs.example/ows?**', async r => {
    const url = new URL(r.request().url());
    if (url.searchParams.get('RESULTTYPE') !== 'hits') return r.fallback();
    const atual = ++tentativas;
    if (atual === 1) await primeira;
    return r.fulfill({ contentType: 'text/xml', body: `<FeatureCollection numberMatched="${atual === 1 ? 99 : 2}"/>` }).catch(() => {});
  });
  await tela.getByRole('tab', { name: 'Retângulo envolvente', exact: true }).click();
  await tela.getByLabel('Retângulo (bbox)').fill('-50,-20,-40,-10');
  await tela.getByRole('button', { name: 'Salvar filtros', exact: true }).click();
  await expect(page.getByRole('status', { name: 'Contando feições de Rios' })).toBeVisible();
  await expect.poll(() => tentativas).toBe(1);
  await page.getByRole('button', { name: 'Filtrar Rios', exact: true }).click();
  await tela.getByLabel('Retângulo (bbox)').fill('-49,-19,-41,-11');
  await tela.getByRole('button', { name: 'Salvar filtros', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Rios (2 feições)', exact: true })).toBeVisible();
  liberar();
  await page.getByRole('button', { name: 'Filtrar Rios', exact: true }).click();
  await expect(tela.getByLabel('Retângulo (bbox)')).toHaveValue('-49,-19,-41,-11');
  await tela.getByRole('button', { name: 'Cancelar', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Rios (2 feições)', exact: true })).toBeVisible();
});
