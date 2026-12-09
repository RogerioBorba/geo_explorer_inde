import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classificarPedido, protegerResposta, criarCacheCatalogo, criarLimitadorProxy } from '../src/lib/request/proxyControles.ts';

test('aceita operações WMS e metadados XML, mas rejeita outros protocolos e operações', () => {
  assert.equal(classificarPedido(new URL('https://dados.example/ows?SERVICE=WMS&REQUEST=GetCapabilities'), '*/*'), 'wms');
  assert.equal(classificarPedido(new URL('https://dados.example/mapa?service=wms&request=GetMap&layers=municipios'), '*/*'), 'wms');
  assert.equal(classificarPedido(new URL('https://dados.example/legenda?service=WMS&request=GetLegendGraphic&layer=municipios'), '*/*'), 'wms');
  assert.equal(classificarPedido(new URL('https://dados.example/csw?service=CSW&request=GetRecordById&id=abc'), 'application/xml'), 'metadado');
  assert.equal(classificarPedido(new URL('https://dados.example/registro.xml'), 'application/xml'), 'metadado');
  for (const value of [
    'https://dados.example/ows?service=WFS&request=GetFeature',
    'https://dados.example/ows?service=WMS&request=GetFeatureInfo',
    'https://dados.example/ows?service=WMS&request=GetMap',
    'https://dados.example/ows?service=WMS&request=GetCapabilities&REQUEST=GetMap'
  ]) assert.equal(classificarPedido(new URL(value), 'application/xml'), null, value);
  assert.equal(classificarPedido(new URL('https://dados.example/portal'), '*/*'), null);
});

test('permite descoberta e leitura WFS, rejeitando escrita e parâmetros ambíguos', () => {
  assert.equal(classificarPedido(new URL('https://dados.example/ows?service=WFS&request=GetCapabilities'), '*/*'), 'wfs');
  assert.equal(classificarPedido(new URL('https://dados.example/ows?service=WFS&request=GetFeature&typeNames=dados:rios&resultType=hits'), '*/*'), 'wfs');
  for (const query of ['service=WFS&request=Transaction', 'service=WFS&request=GetFeature', 'service=WFS&request=GetFeature&typeName=a&TYPENAME=b']) {
    assert.equal(classificarPedido(new URL(`https://dados.example/ows?${query}`), '*/*'), null);
  }
});

test('GetFeatureInfo exige camadas, consulta e formato explícitos sem parâmetros ambíguos', () => {
  const base = 'https://dados.example/ows?service=WMS&request=GetFeatureInfo&layers=a&query_layers=a&info_format=application/json';
  assert.equal(classificarPedido(new URL(base), '*/*'), 'wms');
  for (const extra of ['&QUERY_LAYERS=b', '&INFO_FORMAT=text/html', '&LAYERS=b']) assert.equal(classificarPedido(new URL(base + extra), '*/*'), null);
  for (const param of ['layers', 'query_layers', 'info_format']) {
    const url = new URL(base); url.searchParams.delete(param);
    assert.equal(classificarPedido(url, '*/*'), null);
  }
  assert.equal(classificarPedido(new URL(base.replace('query_layers=a', 'query_layers=b')), '*/*'), null);
});

test('DescribeFeatureType é leitura WFS com tipo explícito e sem ambiguidade', () => {
  assert.equal(classificarPedido(new URL('https://dados.example/ows?service=WFS&request=DescribeFeatureType&typeNames=dados:rios'), '*/*'), 'wfs');
  for (const query of ['request=DescribeFeatureType', 'request=DescribeFeatureType&typeNames=', 'request=DescribeFeatureType&typeNames=a&TYPENAMES=b', 'request=DescribeFeatureType&typeName=a&typeNames=b', 'request=Transaction&typeNames=a']) {
    assert.equal(classificarPedido(new URL(`https://dados.example/ows?service=WFS&${query}`), '*/*'), null);
  }
});

test('preserva XML, imagem e status, mas impede conteúdo ativo na origem da aplicação', async () => {
  const xml = protegerResposta(new Response('<MD_Metadata/>', { status: 200, headers: { 'Content-Type': 'text/xml' } }));
  assert.equal(xml.headers.get('Content-Type'), 'text/xml');
  assert.equal(xml.headers.get('X-Content-Type-Options'), 'nosniff');
  assert.equal(xml.headers.get('Content-Security-Policy'), 'sandbox');
  assert.equal(await xml.text(), '<MD_Metadata/>');
  const image = protegerResposta(new Response('png', { status: 206, headers: { 'Content-Type': 'image/png' } }));
  assert.equal(image.status, 206);
  assert.equal(image.headers.get('Content-Type'), 'image/png');
  for (const type of ['text/html', 'image/svg+xml', 'application/xhtml+xml']) {
    const unsafe = protegerResposta(new Response('<script>alert(1)</script>', { headers: { 'Content-Type': type } }));
    assert.equal(unsafe.headers.get('Content-Type'), 'text/plain; charset=utf-8');
    assert.equal(unsafe.headers.get('Content-Security-Policy'), 'sandbox');
  }
});

test('cache compartilha a atualização e não mantém autorização expirada após falha', async () => {
  let now = 0;
  let loads = 0;
  const cache = criarCacheCatalogo(100, () => now);
  const load = async () => { loads++; return new Set(['dados.example']); };
  const [first, second] = await Promise.all([cache.obter(load), cache.obter(load)]);
  assert.strictEqual(first, second);
  assert.equal(loads, 1);
  assert.strictEqual(await cache.obter(load), first);
  now = 101;
  await assert.rejects(cache.obter(async () => { throw new Error('indisponível'); }));
  assert.equal(loads, 1);
  assert.notStrictEqual(await cache.obter(load), first);
  assert.equal(loads, 2);
});

test('limita pico, concorrência e libera vagas após sucesso ou falha', () => {
  let now = 0;
  const limiter = criarLimitadorProxy({ requisicoesPorMinuto: 60, pico: 2, simultaneasCliente: 1, simultaneasGlobais: 2, simultaneasHost: 1 }, () => now);
  const a = limiter.admitir('cliente-a', 'host-a');
  assert.equal(a.aceito, true);
  assert.equal(limiter.admitir('cliente-a', 'host-b').aceito, false);
  assert.equal(limiter.admitir('cliente-b', 'host-a').aceito, false);
  if (a.aceito) a.liberar();
  const b = limiter.admitir('cliente-a', 'host-a');
  assert.equal(b.aceito, true);
  if (b.aceito) b.liberar();
  const denied = limiter.admitir('cliente-a', 'host-a');
  assert.equal(denied.aceito, false);
  assert.ok(denied.retryAfterSeconds >= 1);
  now = 1000;
  const next = limiter.admitir('cliente-a', 'host-a');
  assert.equal(next.aceito, true);
  if (next.aceito) next.liberar();
});

test('recupera admissão de novos clientes após expirar dez mil identidades', () => {
  let now = 0;
  const limiter = criarLimitadorProxy({ requisicoesPorMinuto: 60, pico: 2, simultaneasCliente: 1, simultaneasGlobais: 2, simultaneasHost: 2 }, () => now);
  for (let i = 0; i < 10000; i++) {
    const admitted = limiter.admitir(`cliente-${i}`, 'host');
    assert.equal(admitted.aceito, true);
    if (admitted.aceito) admitted.liberar();
  }
  assert.equal(limiter.admitir('novo', 'host').aceito, false);
  now = 120000;
  const next = limiter.admitir('novo', 'host');
  assert.equal(next.aceito, true);
  if (next.aceito) next.liberar();
});
