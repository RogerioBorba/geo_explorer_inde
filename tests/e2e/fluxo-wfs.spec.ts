import { test, expect } from '@playwright/test';

for (const caso of [
  { nome: 'metadado WFS 2 por xlink e URL relativa', version: '2.0.0', metadata: '<wfs:MetadataURL xlink:href="/metadados/rios.xml"/>', endereco: 'https://wfs.example/metadados/rios.xml' },
  { nome: 'metadado WFS 1.1 como texto', version: '1.1.0', metadata: '<wfs:MetadataURL type="TC211" format="text/xml">https://metadados.example/rios.xml</wfs:MetadataURL>', endereco: 'https://metadados.example/rios.xml' },
  { nome: 'metadado inválido não oferece ação', version: '2.0.0', metadata: '<wfs:MetadataURL xlink:href="javascript:alert(1)"/>', endereco: '' },
  { nome: 'feição sem metadado não oferece ação', version: '2.0.0', metadata: '', endereco: '' }
]) test(caso.nome, async ({ page }) => {
  await page.route(/tile\.openstreetmap\.org/, route => route.abort());
  await page.route('**/api/inde/catalogos-servicos/ibge', route => route.fulfill({ json: [{ descricao: 'ANA', wfsGetCapabilities: 'https://wfs.example/ows?service=WFS&request=GetCapabilities' }] }));
  await page.route('https://wfs.example/**', route => {
    if (new URL(route.request().url()).searchParams.get('RESULTTYPE') === 'hits') return route.fulfill({ contentType: 'text/xml', body: '<FeatureCollection numberMatched="0"/>' });
    return route.fulfill({ contentType: 'text/xml', body: xml.replace('version="2.0.0"', `version="${caso.version}"`).replace('</wfs:FeatureType>', `${caso.metadata}</wfs:FeatureType>`) });
  });
  await page.goto('/visualizador/ol');
  await page.getByLabel('Instituição e serviço WFS').selectOption({ label: 'ANA' });
  await page.getByRole('button', { name: 'Listar feições', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Rios (0 feições)' })).toBeVisible();
  const link = page.getByRole('link', { name: 'Metadados de Rios', exact: true });
  if (caso.endereco) {
    await expect(link).toBeVisible();
    await expect(link).toHaveAttribute('href', `/metadado?link=${encodeURIComponent(caso.endereco)}`);
    await expect(link).toHaveAttribute('target', '_blank');
    await expect(link.locator('..').getByRole('button', { name: 'Adicionar Rios ao mapa', exact: true })).toBeVisible();
  } else await expect(link).toHaveCount(0);
});

const xml = `<wfs:WFS_Capabilities xmlns:wfs="http://www.opengis.net/wfs/2.0" xmlns:o="http://www.opengis.net/ows/1.1" xmlns:xlink="http://www.w3.org/1999/xlink" version="2.0.0"><o:OperationsMetadata><o:Operation name="GetFeature"><o:DCP><o:HTTP><o:Get xlink:href="https://wfs.example/ows"/></o:HTTP></o:DCP><o:Parameter name="outputFormat"><o:AllowedValues><o:Value>application/json</o:Value></o:AllowedValues></o:Parameter></o:Operation></o:OperationsMetadata><wfs:FeatureTypeList><wfs:FeatureType><wfs:Name>dados:rios</wfs:Name><wfs:Title>Rios</wfs:Title><wfs:DefaultCRS>urn:ogc:def:crs:EPSG::4326</wfs:DefaultCRS></wfs:FeatureType></wfs:FeatureTypeList></wfs:WFS_Capabilities>`;

test('WFS lista por botão, conta, adiciona e remove na lista compartilhada', async ({ page }) => {
  let consultas = 0;
  let liberarHits!: () => void;
  const hitsPendente = new Promise<void>(resolve => { liberarHits = resolve; });
  await page.route(/tile\.openstreetmap\.org/, route => route.abort());
  await page.route('**/api/inde/catalogos-servicos/ibge', route => route.fulfill({ json: [{ descricao: 'IBGE - CCAR', sigla: 'IBGE', wfsAvailable: true, wfsGetCapabilities: 'https://wfs.example/ows?service=WFS&request=GetCapabilities' }] }));
  await page.route('https://wfs.example/**', route => {
    consultas++;
    const url = new URL(route.request().url());
    if (url.searchParams.get('RESULTTYPE') === 'hits') return hitsPendente.then(() => route.fulfill({ contentType: 'text/xml', body: '<wfs:FeatureCollection xmlns:wfs="http://www.opengis.net/wfs/2.0" numberMatched="1" numberReturned="0"/>' }));
    if (url.searchParams.get('REQUEST') === 'GetFeature') return route.fulfill({ json: { type: 'FeatureCollection', features: [{ type: 'Feature', geometry: { type: 'Point', coordinates: [-47, -15] }, properties: { nome: 'Rio' } }] } });
    return route.fulfill({ contentType: 'text/xml', body: xml });
  });
  await page.goto('/visualizador/ol');
  await page.getByLabel('Instituição e serviço WFS', { exact: true }).selectOption({ label: 'IBGE - CCAR' });
  expect(consultas).toBe(0);
  await page.getByRole('button', { name: 'Listar feições', exact: true }).click();
  await expect(page.getByRole('status', { name: 'Contando feições de Rios' })).toBeVisible();
  await page.getByRole('button', { name: 'Adicionar Rios ao mapa', exact: true }).click();
  await expect(page.getByRole('status', { name: 'Contando feições selecionadas de Rios' })).toBeVisible();
  liberarHits();
  await expect(page.getByRole('heading', { name: 'Rios (1 feições)' })).toBeVisible();
  await expect(page.getByRole('status', { name: 'Contando feições de Rios' })).toHaveCount(0);
  await expect(page.getByRole('status', { name: 'Contando feições selecionadas de Rios' })).toHaveCount(0);
  const selecionadas = page.getByRole('region', { name: 'Camadas selecionadas', exact: true });
  await expect(selecionadas).toContainText('Rios (1 feições)');
  await expect(page.getByRole('status').filter({ hasText: 'Camada Rios carregada.' })).toBeAttached();
  await page.getByRole('button', { name: 'Remover Rios do mapa', exact: true }).click();
  await expect(selecionadas).not.toContainText('Rios');
  await page.getByRole('button', { name: 'Limpar URL WFS', exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'URL WFS GetCapabilities', exact: true })).toHaveValue('');
  await expect(page.getByLabel('Instituição e serviço WFS', { exact: true })).toHaveValue('');
  await expect(page.getByRole('heading', { name: 'Rios (1 feições)' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Listar feições', exact: true })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Limpar URL WFS', exact: true })).toBeDisabled();
});

for (const caso of [
  { nome: 'WFS 1.1 com zero', version: '1.1.0', body: '<FeatureCollection numberOfFeatures="0"/>', titulo: 'Rios (0 feições)' },
  { nome: 'total desconhecido', version: '2.0.0', body: '<FeatureCollection numberMatched="unknown"/>', titulo: 'Rios (quantidade indisponível)' },
  { nome: 'resposta de contagem malformada', version: '2.0.0', body: '<FeatureCollection', titulo: 'Rios (quantidade indisponível)' }
]) test(caso.nome, async ({ page }) => {
  await page.route(/tile\.openstreetmap\.org/, route => route.abort());
  await page.route('**/api/inde/catalogos-servicos/ibge', route => route.fulfill({ json: [{ descricao: 'ANA', wfsGetCapabilities: 'https://wfs.example/ows?request=GetCapabilities&service=WFS' }] }));
  await page.route('https://wfs.example/**', route => {
    const url = new URL(route.request().url());
    if (url.searchParams.get('RESULTTYPE') === 'hits') {
      expect(url.searchParams.get(caso.version.startsWith('2.') ? 'TYPENAMES' : 'TYPENAME')).toBe('dados:rios');
      return route.fulfill({ contentType: 'text/xml', body: caso.body });
    }
    return route.fulfill({ contentType: 'text/xml', body: xml.replace('version="2.0.0"', `version="${caso.version}"`) });
  });
  await page.goto('/visualizador/ol');
  await page.getByLabel('Instituição e serviço WFS').selectOption({ label: 'ANA' });
  await page.getByRole('button', { name: 'Listar feições', exact: true }).click();
  await expect(page.getByRole('heading', { name: caso.titulo, exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Adicionar Rios ao mapa', exact: true })).toBeEnabled();
  await expect(page.getByRole('status', { name: 'Contando feições de Rios' })).toHaveCount(0);
});

test('WFS 2.0.2 usa GML padrão e mantém versão da requisição', async ({ page }) => {
  await page.route(/tile\.openstreetmap\.org/, route => route.abort());
  await page.route('**/api/inde/catalogos-servicos/ibge', route => route.fulfill({ json: [{ descricao: 'ANA', wfsGetCapabilities: 'https://wfs.example/ows?service=WFS&request=GetCapabilities' }] }));
  await page.route('https://wfs.example/**', route => {
    const url = new URL(route.request().url());
    if (url.searchParams.get('RESULTTYPE') === 'hits') return route.fulfill({ contentType: 'text/xml', body: '<FeatureCollection numberMatched="1"/>' });
    if (url.searchParams.get('REQUEST') === 'GetFeature') {
      expect(url.searchParams.get('VERSION')).toBe('2.0.2');
      expect(url.searchParams.has('OUTPUTFORMAT')).toBe(false);
      return route.fulfill({ contentType: 'application/gml+xml', body: '<wfs:FeatureCollection xmlns:wfs="http://www.opengis.net/wfs/2.0" xmlns:gml="http://www.opengis.net/gml/3.2" xmlns:dados="http://example.org/dados" numberMatched="1" numberReturned="1"><wfs:member><dados:rios gml:id="rios.1"><dados:geom><gml:Point srsName="EPSG:4326"><gml:pos>-47 -15</gml:pos></gml:Point></dados:geom></dados:rios></wfs:member></wfs:FeatureCollection>' });
    }
    return route.fulfill({ contentType: 'text/xml', body: xml.replace('version="2.0.0"', 'version="2.0.2"').replace('application/json', 'application/gml+xml; version=3.2') });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/visualizador/ol');
  await page.getByLabel('Instituição e serviço WFS').selectOption({ label: 'ANA' });
  await page.getByRole('button', { name: 'Listar feições', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Rios (1 feições)' })).toBeVisible();
  await page.getByRole('button', { name: 'Adicionar Rios ao mapa', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Camada Rios carregada.' })).toBeAttached();
  await expect(page.getByRole('button', { name: 'Remover Rios do mapa', exact: true })).toBeVisible();
});
