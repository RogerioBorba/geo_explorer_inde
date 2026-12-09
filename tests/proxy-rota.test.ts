import { test } from 'node:test';
import assert from 'node:assert/strict';
import { _criarHandlerProxy } from '../src/routes/api/get/+server.ts';
import { criarCacheCatalogo, criarLimitadorProxy } from '../src/lib/request/proxyControles.ts';

const target = 'https://dados.example/ows?service=WMS&request=GetCapabilities';
const catalog = [{ wmsGetCapabilities: target }];
const limits = { requisicoesPorMinuto: 60, pico: 10, simultaneasCliente: 1, simultaneasGlobais: 1, simultaneasHost: 1 };

test('GetFeatureInfo preserva resposta e status somente em host WMS autorizado', async () => {
  let chamadas = 0;
  const handler = _criarHandlerProxy({ cache: criarCacheCatalogo(300000), limitador: criarLimitadorProxy(limits), consultar: async () => {
    chamadas++;
    return new Response('{"type":"FeatureCollection","features":[]}', { status: 206, headers: { 'Content-Type': 'application/json' } });
  } });
  const query = '?service=WMS&request=GetFeatureInfo&layers=a&query_layers=a&info_format=application/json';
  const fetcher = async () => Response.json([{ wmsGetCapabilities: target, wfsGetCapabilities: 'https://wfs.example/ows' }]);
  const resposta = await handler(event(`https://dados.example/ows${query}`, undefined, fetcher));
  assert.equal(resposta.status, 206);
  assert.equal(resposta.headers.get('Content-Type'), 'application/json');
  assert.equal(await resposta.text(), '{"type":"FeatureCollection","features":[]}');
  assert.equal((await handler(event(`https://wfs.example/ows${query}`, undefined, fetcher))).status, 403);
  assert.equal(chamadas, 1);
});

function event(url = target, signal = new AbortController().signal, fetcher = async () => Response.json(catalog), accept = '*/*') {
  return {
    url: new URL(`http://localhost/api/get?url=${encodeURIComponent(url)}`),
    request: new Request('http://localhost/api/get', { signal, headers: { Accept: accept } }),
    fetch: fetcher,
    getClientAddress: () => '203.0.113.8'
  } as unknown as Parameters<ReturnType<typeof _criarHandlerProxy>>[0];
}

test('rota usa catálogo compartilhado e devolve XML seguro com status original', async () => {
  let catalogCalls = 0;
  const handler = _criarHandlerProxy({
    cache: criarCacheCatalogo(300000),
    limitador: criarLimitadorProxy(limits),
    consultar: async () => new Response('<WMS_Capabilities/>', { status: 200, headers: { 'Content-Type': 'application/vnd.ogc.wms_xml' } })
  });
  const fetcher = async () => { catalogCalls++; return Response.json(catalog); };
  const a = await handler(event(target, undefined, fetcher));
  const b = await handler(event(target, undefined, fetcher));
  assert.equal(a.status, 200);
  assert.equal(a.headers.get('Content-Type'), 'application/vnd.ogc.wms_xml');
  assert.equal(a.headers.get('Content-Security-Policy'), 'sandbox');
  assert.equal(await b.text(), '<WMS_Capabilities/>');
  assert.equal(catalogCalls, 1);
});

test('rota recusa concorrência com 429 e libera a vaga após término', async () => {
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  let calls = 0;
  const handler = _criarHandlerProxy({
    cache: criarCacheCatalogo(300000),
    limitador: criarLimitadorProxy(limits),
    consultar: async () => { calls++; await pending; return new Response('ok', { headers: { 'Content-Type': 'text/plain' } }); }
  });
  const first = handler(event());
  while (calls === 0) await new Promise(resolve => setTimeout(resolve, 1));
  const denied = await handler(event());
  assert.equal(denied.status, 429);
  assert.equal(denied.headers.get('Retry-After'), '1');
  release();
  assert.equal((await first).status, 200);
  assert.equal((await handler(event())).status, 200);
});

test('rota libera vaga quando a requisição é cancelada', async () => {
  const controller = new AbortController();
  let calls = 0;
  const handler = _criarHandlerProxy({
    cache: criarCacheCatalogo(300000),
    limitador: criarLimitadorProxy(limits),
    consultar: async (_url, signal) => {
      calls++;
      if (calls > 1) return new Response('ok');
      return new Promise<Response>((_resolve, reject) => signal.addEventListener('abort', () => reject(new Error('abortada')), { once: true }));
    }
  });
  const first = handler(event(target, controller.signal));
  while (calls === 0) await new Promise(resolve => setTimeout(resolve, 1));
  controller.abort();
  assert.equal((await first).status, 504);
  assert.equal((await handler(event())).status, 200);
});

test('rota separa host de metadados de operações WMS e neutraliza HTML', async () => {
  const metadataUrl = 'https://metadados.example/registro.xml';
  const handler = _criarHandlerProxy({
    cache: criarCacheCatalogo(300000),
    limitador: criarLimitadorProxy(limits),
    consultar: async () => new Response('<script>alert(1)</script>', { status: 503, headers: { 'Content-Type': 'text/html' } })
  });
  const fetcher = async () => Response.json([{ ...catalog[0], url_metadados: 'https://metadados.example/geonetwork' }]);
  const metadata = await handler(event(metadataUrl, undefined, fetcher, 'application/xml'));
  assert.equal(metadata.status, 503);
  assert.equal(metadata.headers.get('Content-Type'), 'text/plain; charset=utf-8');
  assert.equal(metadata.headers.get('X-Content-Type-Options'), 'nosniff');
  const map = await handler(event('https://metadados.example/ows?service=WMS&request=GetMap&layers=foo', undefined, fetcher));
  assert.equal(map.status, 403);
});

test('DescribeFeatureType preserva esquema e Content-Type apenas em host WFS autorizado', async () => {
  const esquema = '<xs:schema xmlns:xs="http://www.w3.org/2001/XMLSchema"/>';
  let chamadas = 0;
  const handler = _criarHandlerProxy({ cache: criarCacheCatalogo(300000), limitador: criarLimitadorProxy(limits), consultar: async () => {
    chamadas++;
    return new Response(esquema, { headers: { 'Content-Type': 'application/xml' } });
  } });
  const fetcher = async () => Response.json([{ wfsGetCapabilities: 'https://wfs.example/ows', wmsGetCapabilities: target }]);
  const query = '?service=WFS&request=DescribeFeatureType&typeNames=d:rios';
  const resposta = await handler(event(`https://wfs.example/ows${query}`, undefined, fetcher));
  assert.equal(resposta.status, 200);
  assert.equal(resposta.headers.get('Content-Type'), 'application/xml');
  assert.equal(await resposta.text(), esquema);
  assert.equal((await handler(event(`https://dados.example/ows${query}`, undefined, fetcher))).status, 403);
  assert.equal((await handler(event(`https://privado.example/ows${query}`, undefined, fetcher))).status, 403);
  assert.equal(chamadas, 1);
});
