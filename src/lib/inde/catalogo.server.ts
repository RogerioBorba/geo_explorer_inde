import type { RequestEvent } from '@sveltejs/kit';
import { criarCacheCatalogo, criarLimitadorProxy } from '../request/proxyControles.ts';
import { lerCorpoLimitado } from '../request/transporte.ts';

export type RegistroCatalogo = Record<string, unknown> & { descricao: string };

/** Catálogo fixo, sem redirecionamentos; uma atualização por instância a cada cinco minutos. */
export function criarConsultaCatalogo(fetcher: typeof fetch = fetch, now: () => number = Date.now) {
  const cache = criarCacheCatalogo<RegistroCatalogo[]>(300000, now);
  return () => cache.obter(async () => {
    const signal = AbortSignal.timeout(20000);
    const response = await fetcher('https://inde.gov.br/api/catalogo/get', { signal, redirect: 'error' });
    if (!response.ok) {
      await response.body?.cancel();
      throw Object.assign(new Error('Catálogo da INDE indisponível.'), { status: response.status });
    }
    const body = await lerCorpoLimitado(response, 1024 * 1024, signal);
    const data: unknown = JSON.parse(new TextDecoder().decode(body ?? undefined));
    if (!Array.isArray(data) || data.some(item => !item || typeof item !== 'object' || typeof item.descricao !== 'string')) {
      throw new Error('Catálogo inválido.');
    }
    return data as RegistroCatalogo[];
  });
}

export const consultarCatalogoINDE = criarConsultaCatalogo();
const limites = { requisicoesPorMinuto: 60, pico: 10, simultaneasCliente: 4, simultaneasGlobais: 8, simultaneasHost: 8 };
const limitadorCatalogo = criarLimitadorProxy(limites);

/** Mesma contenção nas rotas geral e adaptada, antes de consultar a fonte externa. */
export function criarHandlerCatalogo(
  transformar: (data: RegistroCatalogo[]) => RegistroCatalogo[] = data => data,
  consultar = consultarCatalogoINDE,
  limitador = limitadorCatalogo
) {
  return async (event?: Pick<RequestEvent, 'getClientAddress'>): Promise<Response> => {
    let client = 'desconhecido';
    try { client = event?.getClientAddress() ?? client; } catch { /* Identidade conservadora. */ }
    const admitted = limitador.admitir(client, 'inde.gov.br');
    const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
    if (!admitted.aceito) return new Response('Limite temporário de consultas ao catálogo.', {
      status: 429, headers: { ...headers, 'Retry-After': String(admitted.retryAfterSeconds) }
    });
    try {
      const body = JSON.stringify(transformar(await consultar()));
      if (Buffer.byteLength(body) > 4 * 1024 * 1024) throw new Error('Catálogo adaptado excede o limite.');
      return new Response(body, { headers: { ...headers, 'Content-Type': 'application/json; charset=utf-8' } });
    } catch (error) {
      const status = error instanceof Error && 'status' in error && typeof error.status === 'number' && error.status >= 400 && error.status <= 599 ? error.status : 502;
      return new Response('Não foi possível carregar o catálogo da INDE.', { status, headers });
    } finally { admitted.liberar(); }
  };
}
