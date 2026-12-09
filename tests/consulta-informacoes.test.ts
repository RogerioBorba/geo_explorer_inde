import { test } from 'node:test';
import assert from 'node:assert/strict';
import { selecionarConsultaWMS, atributosFeicao, lerInformacoesJSON } from '../src/lib/ogc/informacoes.ts';
import { urlConsultaWMS } from '../src/lib/components/openlayers/map/consultaWMS.ts';

test('consulta WMS exige queryable, operação GET e formato anunciado compatível', () => {
  const operacao = { name: 'GetFeatureInfo', formats: ['image/png', 'text/html', 'application/json'], getURLs: ['https://dados.example/info'], postURLs: [] };
  assert.deepEqual(selecionarConsultaWMS(true, [operacao]), { endpoint: 'https://dados.example/info', formato: 'application/json' });
  assert.equal(selecionarConsultaWMS(false, [operacao]), undefined);
  assert.equal(selecionarConsultaWMS(true, []), undefined);
  assert.equal(selecionarConsultaWMS(true, [{ ...operacao, getURLs: [] }]), undefined);
  assert.equal(selecionarConsultaWMS(true, [{ ...operacao, formats: ['image/png'] }]), undefined);
});

for (const version of ['1.1.1', '1.3.0']) test(`GetFeatureInfo ${version} respeita projeção, estilo, endpoint e parâmetros de pixel`, () => {
  const config = { version, projection: 'EPSG:4326', format: 'image/png', style: 'estilo', serviceId: 's', origem: 'Origem', consulta: { endpoint: 'https://dados.example/info?request=GetMap&layers=velha&token=publico', formato: 'text/plain' } };
  const url = new URL(urlConsultaWMS('dados:rios', config, [0, 0], 1000, 'EPSG:3857')!);
  assert.equal(url.pathname, '/info');
  assert.equal(url.searchParams.get('REQUEST'), 'GetFeatureInfo');
  assert.equal(url.searchParams.get('QUERY_LAYERS'), 'dados:rios');
  assert.equal(url.searchParams.get('LAYERS'), 'dados:rios');
  assert.equal(url.searchParams.get('STYLES'), 'estilo');
  assert.equal(url.searchParams.get('INFO_FORMAT'), 'text/plain');
  assert.equal(url.searchParams.get('token'), 'publico');
  assert.equal(url.searchParams.get('request'), null);
  assert.equal(url.searchParams.get(version === '1.3.0' ? 'CRS' : 'SRS'), 'EPSG:4326');
  assert.ok(Number.isInteger(Number(url.searchParams.get(version === '1.3.0' ? 'I' : 'X'))));
  assert.ok(Number.isInteger(Number(url.searchParams.get(version === '1.3.0' ? 'J' : 'Y'))));
  assert.equal(urlConsultaWMS('a', config, [NaN, 0], 10, 'EPSG:3857'), undefined);
});

test('atributos mantêm zero, falso, nulo e estruturas, sem a geometria da feição', () => {
  assert.deepEqual(atributosFeicao({ nome: '<script>teste</script>', total: 0, ativo: false, vazio: null, detalhe: { a: 1 }, shape: {} }, 'shape', 'id.1'), [
    { nome: 'Identificador', valor: 'id.1' }, { nome: 'nome', valor: '<script>teste</script>' }, { nome: 'total', valor: '0' }, { nome: 'ativo', valor: 'false' }, { nome: 'vazio', valor: '—' }, { nome: 'detalhe', valor: '{"a":1}' }
  ]);
});

test('BBOX de EPSG:4326 inverte eixos somente no WMS 1.3.0', () => {
  const config = { projection: 'EPSG:4326', format: 'image/png', style: '', serviceId: 's', origem: 'Origem', consulta: { endpoint: 'https://dados.example/info', formato: 'application/json' } };
  const bbox = (version: string) => new URL(urlConsultaWMS('a', { ...config, version }, [-5788613, -1689200], 1000, 'EPSG:3857')!).searchParams.get('BBOX')!.split(',').map(Number);
  const anterior = bbox('1.1.1');
  assert.deepEqual(bbox('1.3.0'), [anterior[1], anterior[0], anterior[3], anterior[2]]);
});

test('JSON de consulta lê coleção, vazio e rejeita resposta malformada ou de exceção', () => {
  assert.equal(lerInformacoesJSON('{"type":"FeatureCollection","features":[]}').length, 0);
  assert.deepEqual(lerInformacoesJSON('{"type":"FeatureCollection","features":[{"id":"a","properties":{"nome":"Rio"},"geometry":{}}]}')[0], [{ nome: 'Identificador', valor: 'a' }, { nome: 'nome', valor: 'Rio' }]);
  assert.throws(() => lerInformacoesJSON('{invalido'));
  assert.throws(() => lerInformacoesJSON('{"exceptions":[{"text":"erro"}]}'));
});
