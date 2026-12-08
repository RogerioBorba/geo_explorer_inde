import type { RequestHandler } from './$types';
import { validarDestino, requisitarCatalogado } from '#lib/request/proxySeguro.ts';
import { classificarPedido, protegerResposta, criarCacheCatalogo, criarLimitadorProxy } from '#lib/request/proxyControles.ts';

function limiteEnv(name: string, fallback: number): number {
  const value = Number(process.env[name]);
  return Number.isSafeInteger(value) && value > 0 && value <= 1000 ? value : fallback;
}

type HostsCatalogo = { wms: ReadonlySet<string>; wfs: ReadonlySet<string>; metadado: ReadonlySet<string> };
const catalogCache = criarCacheCatalogo<HostsCatalogo>(300000);
const limiter = criarLimitadorProxy({
  requisicoesPorMinuto: limiteEnv('PROXY_REQUISICOES_POR_MINUTO', 60),
  pico: limiteEnv('PROXY_PICO', 10),
  simultaneasCliente: limiteEnv('PROXY_SIMULTANEAS_CLIENTE', 4),
  simultaneasGlobais: limiteEnv('PROXY_SIMULTANEAS_GLOBAIS', 8),
  simultaneasHost: limiteEnv('PROXY_SIMULTANEAS_HOST', 4)
});

function adicionarHost(hosts: Set<string>, value: unknown) {
  if (typeof value === 'string') try { hosts.add(new URL(value).hostname); } catch { /* Registro inválido não autoriza destino. */ }
}

type Dependencies = {
  cache?: ReturnType<typeof criarCacheCatalogo<HostsCatalogo>>;
  limitador?: ReturnType<typeof criarLimitadorProxy>;
  consultar?: typeof requisitarCatalogado;
};

export function _criarHandlerProxy({ cache = catalogCache, limitador = limiter, consultar = requisitarCatalogado }: Dependencies = {}): RequestHandler {
  return async ({ url, request, fetch, getClientAddress }) => {
    const target = url.searchParams.get('url');
    if (!target) return new Response('Informe o destino.', { status: 400 });
    let parsed: URL;
    try { parsed = new URL(target); } catch { return new Response('URL inválida.', { status: 400 }); }
    const operation = classificarPedido(parsed, request.headers.get('accept') ?? '*/*');
    if (!operation) return new Response('Operação não permitida pelo proxy.', { status: 403 });
    const signal = AbortSignal.any([request.signal, AbortSignal.timeout(65000)]);
    try {
      const hosts = await cache.obter(async () => {
        const catalog = await fetch('/api/inde/catalogos-servicos/ibge', { signal: AbortSignal.timeout(20000) });
        if (!catalog.ok) throw new Error('Catálogo indisponível.');
        const data: unknown = await catalog.json();
        if (!Array.isArray(data)) throw new Error('Catálogo inválido.');
        const wms = new Set<string>();
        const wfs = new Set<string>();
        const metadado = new Set<string>();
        for (const entry of data) {
          if (!entry || typeof entry !== 'object') continue;
          const record = entry as Record<string, unknown>;
          for (const key of ['url', 'wmsGetCapabilities']) adicionarHost(wms, record[key]);
          adicionarHost(wfs, record.wfsGetCapabilities);
          for (const key of ['url', 'wmsGetCapabilities', 'url_metadados', 'cswGetCapabilities']) adicionarHost(metadado, record[key]);
        }
        return { wms, wfs, metadado };
      });
      signal.throwIfAborted();
      try { parsed = validarDestino(target, hosts[operation]); } catch { return new Response('Destino não permitido.', { status: 403 }); }
      let client: string;
      try { client = getClientAddress(); } catch { client = 'desconhecido'; }
      const admitted = limitador.admitir(client, parsed.hostname);
      if (!admitted.aceito) return new Response('Limite temporário de requisições ao proxy.', { status: 429, headers: { 'Retry-After': String(admitted.retryAfterSeconds) } });
      try {
        return protegerResposta(await consultar(parsed, signal, request.headers.get('accept') ?? '*/*'));
      } finally {
        admitted.liberar();
      }
    } catch {
      return new Response(signal.aborted ? 'O serviço excedeu o tempo limite ou foi cancelado.' : 'Não foi possível consultar o serviço.', { status: signal.aborted ? 504 : 502 });
    }
  };
}

export const GET = _criarHandlerProxy();
