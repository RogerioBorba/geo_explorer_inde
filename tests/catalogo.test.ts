import { test } from 'node:test';
import assert from 'node:assert/strict';
import { _criarHandlerCatalogoIBGE } from '../src/routes/api/inde/catalogos-servicos/ibge/+server.ts';
import { criarConsultaCatalogo, criarHandlerCatalogo } from '../src/lib/inde/catalogo.server.ts';
import { criarLimitadorProxy } from '../src/lib/request/proxyControles.ts';

function handler() {
  return _criarHandlerCatalogoIBGE(criarConsultaCatalogo((input, init) => fetch(input, init)));
}

test('desdobra somente IBGE e preserva demais catálogos', async () => {
  const GET = handler();
  const original = globalThis.fetch;
  globalThis.fetch = async () => Response.json([{ descricao: 'IBGE - Geral' }, { descricao: 'ANA - Dados', wmsGetCapabilities: 'https://ana.example/wms' }]);
  try {
    const response = await GET();
    const result = await response.json();
    assert.equal(result.filter((item: { sigla?: string }) => item.sigla === 'IBGE').length, 8);
    assert.deepEqual(result.at(-1), { descricao: 'ANA - Dados', wmsGetCapabilities: 'https://ana.example/wms' });
  } finally { globalThis.fetch = original; }
});
test('catálogo malformado responde erro controlado', async () => {
  const GET = handler();
  const original = globalThis.fetch;
  globalThis.fetch = async () => Response.json({ erro: 'inválido' });
  try { assert.equal((await GET()).status, 502); } finally { globalThis.fetch = original; }
});

test('compartilha atualização do catálogo entre chamadas concorrentes', async () => {
  const GET = handler();
  const original = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => { calls++; return Response.json([{ descricao: 'ANA - Dados' }]); };
  try {
    const responses = await Promise.all([GET(), GET()]);
    assert.deepEqual(responses.map(response => response.status), [200, 200]);
    assert.equal(calls, 1);
  } finally { globalThis.fetch = original; }
});

test('recusa catálogo externo maior que 1 MiB', async () => {
  const GET = handler();
  const original = globalThis.fetch;
  globalThis.fetch = async () => Response.json([{ descricao: 'x'.repeat(1024 * 1024) }]);
  try { assert.equal((await GET()).status, 502); } finally { globalThis.fetch = original; }
});

test('catálogo expirado não é reutilizado após falha, permitindo recuperação', async () => {
  let now = 0;
  let status = 200;
  let calls = 0;
  const consultar = criarConsultaCatalogo(async (_input, init) => {
    assert.equal(init?.redirect, 'error');
    calls++;
    return Response.json([{ descricao: 'ANA' }], { status });
  }, () => now);
  assert.equal((await consultar())[0].descricao, 'ANA');
  await consultar();
  assert.equal(calls, 1);
  now = 300001;
  status = 503;
  await assert.rejects(consultar());
  status = 200;
  await consultar();
  assert.equal(calls, 3);
});

test('rotas de catálogo recusam excesso com 429 e Retry-After sem consultar a fonte', async () => {
  let calls = 0;
  const limitador = criarLimitadorProxy({ requisicoesPorMinuto: 60, pico: 1, simultaneasCliente: 1, simultaneasGlobais: 1, simultaneasHost: 1 });
  const GET = criarHandlerCatalogo(data => data, async () => { calls++; return [{ descricao: 'ANA' }]; }, limitador);
  assert.equal((await GET()).status, 200);
  const denied = await GET();
  assert.equal(denied.status, 429);
  assert.ok(Number(denied.headers.get('Retry-After')) > 0);
  assert.equal(calls, 1);
});
