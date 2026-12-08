import { test } from 'node:test';
import assert from 'node:assert/strict';
import { catalogosWFS } from '../src/lib/inde/catalogos.ts';
import { tituloFeicao, urlGetFeature } from '../src/lib/ogc/wfs/descoberta.ts';
import * as descoberta from '../src/lib/ogc/wfs/descoberta.ts';

test('WFS preserva catálogos por departamento e ignora indisponíveis', () => {
  const dados = ['CCAR', 'BDIA'].map(dep => ({ descricao: `IBGE - ${dep}`, sigla: 'IBGE', wfsGetCapabilities: `https://example.org/${dep}`, wfsAvailable: true }));
  assert.deepEqual(catalogosWFS([...dados, { descricao: 'Indisponível', wfsAvailable: false, wfsGetCapabilities: 'https://example.org' }]).map(cat => cat.titulo), ['IBGE - CCAR', 'IBGE - BDIA']);
});

test('DescribeFeatureType usa endpoint anunciado e limpa parâmetros de feições herdados', () => {
  assert.equal(typeof descoberta.urlDescribeFeatureType, 'function');
  const url = new URL(descoberta.urlDescribeFeatureType({ version: '2.0.2', endpoint: 'https://dados.example/ows', describeEndpoint: 'https://dados.example/schema?workspace=base&FILTER=antigo&count=2&outputFormat=json' }, 'd:rios'));
  assert.equal(url.pathname, '/schema');
  assert.equal(url.searchParams.get('REQUEST'), 'DescribeFeatureType');
  assert.equal(url.searchParams.get('TYPENAMES'), 'd:rios');
  assert.equal(url.searchParams.get('workspace'), 'base');
  assert.equal(url.searchParams.has('FILTER'), false);
  assert.equal(url.searchParams.has('count'), false);
  assert.equal(url.searchParams.has('outputFormat'), false);
  assert.throws(() => descoberta.urlDescribeFeatureType({ version: '2.0.0', endpoint: 'https://dados.example/ows' }, 'rios'));
});
test('GetFeature respeita versão, consulta hits e limpa parâmetros antigos sem perder autenticação não sensível', () => {
  for (const version of ['1.0.0', '1.1.0', '2.0.0', '2.0.2']) {
    const doc = { version, endpoint: 'https://example.org/ows?request=GetCapabilities&typeName=antigo&count=5&workspace=dados', formato: 'application/json' };
    const hits = new URL(urlGetFeature(doc, 'dados:rios', true));
    assert.equal(hits.searchParams.get('RESULTTYPE'), 'hits');
    assert.equal(hits.searchParams.get(version.startsWith('2.') ? 'TYPENAMES' : 'TYPENAME'), 'dados:rios');
    assert.equal(hits.searchParams.get('workspace'), 'dados');
    assert.equal(hits.searchParams.has('count'), false);
    assert.equal(hits.searchParams.has('OUTPUTFORMAT'), false);
    assert.equal(new URL(urlGetFeature(doc, 'dados:rios')).searchParams.get('OUTPUTFORMAT'), 'application/json');
  }
});
test('título distingue zero, contagem pendente e quantidade desconhecida', () => {
  assert.equal(tituloFeicao({ nome: 'rios', titulo: 'Rios', quantidade: 0 }), 'Rios (0 feições)');
  assert.equal(tituloFeicao({ nome: 'rios', titulo: 'Rios', contando: true }), 'Rios (contando feições…)');
  assert.equal(tituloFeicao({ nome: 'rios', titulo: 'Rios' }), 'Rios (quantidade indisponível)');
});

 test('GetFeature aplica limite global e BBOX explícito sem herdar filtros antigos', () => {
  const doc = { version: '2.0.0', endpoint: 'https://example.org/ows?bbox=velho&FILTER=velho', filtros: { count: 1500, bbox: [-50, -20, -40, -10] as [number, number, number, number] } };
  const url = new URL(urlGetFeature(doc, 'dados:rios', false, { inicio: 1000, limite: 1000 }));
  assert.equal(url.searchParams.get('COUNT'), '500');
  assert.equal(url.searchParams.get('BBOX'), '-50,-20,-40,-10,urn:ogc:def:crs:OGC::CRS84');
  assert.equal(url.searchParams.has('FILTER'), false);
  const hits = new URL(urlGetFeature(doc, 'dados:rios', true));
  assert.equal(hits.searchParams.get('BBOX'), url.searchParams.get('BBOX'));
  assert.equal(hits.searchParams.has('COUNT'), false);
});

test('GetFeature preserva XML alfanumérico/espacial e limita count sem paginação', () => {
  const filter = '<fes:Filter xmlns:fes="http://www.opengis.net/fes/2.0"><fes:PropertyIsEqualTo><fes:ValueReference>nome</fes:ValueReference><fes:Literal>Rio &amp; Sul</fes:Literal></fes:PropertyIsEqualTo></fes:Filter>';
  const doc = { version: '2.0.2', endpoint: 'https://example.org/ows', filtros: { count: 12, filter } };
  const url = new URL(urlGetFeature(doc,'rios'));
  assert.equal(url.searchParams.get('COUNT'), '12');
  assert.equal(url.searchParams.get('FILTER'), filter);
  assert.equal(new URL(urlGetFeature(doc, 'rios',true)).searchParams.get('FILTER'), filter);
  const antiga = new URL(urlGetFeature({ ...doc, version: '1.1.0' }, 'rios'));
  assert.equal(antiga.searchParams.has('COUNT'), false);
  assert.equal(antiga.searchParams.has('FILTER'), false);
});
