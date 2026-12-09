/** Política do proxy de leitura. Não depende de componentes nem do renderizador. */

export type PedidoProxy = 'wms' | 'wfs' | 'metadado';

export function classificarPedido(url: URL, accept: string): PedidoProxy | null {
  const parameters = new Map<string, string>();
  for (const [key, value] of url.searchParams) {
    const normalized = key.toLowerCase();
    if (['service', 'request', 'layers', 'layer', 'typename', 'typenames', 'resulttype', 'query_layers', 'info_format'].includes(normalized) && parameters.has(normalized)) return null;
    parameters.set(normalized, value);
  }
  const service = parameters.get('service')?.toUpperCase();
  const operation = parameters.get('request')?.toLowerCase();
  if (service === 'WFS') {
    if (operation === 'getcapabilities') return 'wfs';
    if (parameters.has('typename') && parameters.has('typenames')) return null;
    if (['getfeature', 'describefeaturetype'].includes(operation ?? '') && (parameters.get('typename')?.trim() || parameters.get('typenames')?.trim())) return 'wfs';
    return null;
  }
  if (service === 'WMS') {
    if (operation === 'getcapabilities') return 'wms';
    if (operation === 'getmap' && parameters.get('layers')?.trim()) return 'wms';
    if (operation === 'getfeatureinfo' && parameters.get('layers')?.trim() && parameters.get('query_layers')?.trim() && parameters.get('info_format')?.trim()) {
      const layers = parameters.get('layers')!.split(',').map(value => value.trim());
      return parameters.get('query_layers')!.split(',').every(value => value.trim() && layers.includes(value.trim())) ? 'wms' : null;
    }
    if (operation === 'getlegendgraphic' && parameters.get('layer')?.trim()) return 'wms';
    return null;
  }
  if (service === 'CSW' && operation === 'getrecordbyid' && parameters.get('id')?.trim()) return 'metadado';
  if (service || operation) return null;
  // MetadataURL pode apontar diretamente para um XML, sem parâmetros OGC.
  return /(?:application|text)\/(?:[\w.+-]*\+)?xml\b/i.test(accept) ? 'metadado' : null;
}

/** Impede que a resposta de um terceiro vire uma página executável na origem local. */
export function protegerResposta(response: Response): Response {
  const contentType = response.headers.get('Content-Type') ?? 'application/octet-stream';
  const mime = contentType.split(';', 1)[0].trim().toLowerCase();
  const active = mime === 'text/html' || mime === 'application/xhtml+xml' || mime === 'image/svg+xml';
  const readable = mime.startsWith('image/') || mime.endsWith('/xml') || mime.endsWith('+xml') || mime === 'application/vnd.ogc.wms_xml' || mime === 'application/vnd.ogc.se_xml' || mime === 'text/plain' || mime === 'application/json';
  const headers = new Headers({
    'Content-Type': active ? 'text/plain; charset=utf-8' : readable ? contentType : 'application/octet-stream',
    'Content-Security-Policy': 'sandbox',
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'no-store'
  });
  if (!active && !readable) headers.set('Content-Disposition', 'attachment');
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

export function criarCacheCatalogo<T>(durationMs: number, now: () => number = Date.now) {
  let value: T | undefined;
  let expires = 0;
  let inflight: Promise<T> | undefined;
  return {
    obter(load: () => Promise<T>): Promise<T> {
      if (value !== undefined && now() < expires) return Promise.resolve(value);
      if (inflight) return inflight;
      inflight = load().then(result => {
        value = result;
        expires = now() + durationMs;
        return result;
      }).catch(error => {
        value = undefined;
        expires = 0;
        throw error;
      }).finally(() => { inflight = undefined; });
      return inflight;
    }
  };
}

export interface LimitesProxy {
  requisicoesPorMinuto: number;
  pico: number;
  simultaneasCliente: number;
  simultaneasGlobais: number;
  simultaneasHost: number;
}

type Admissao = { aceito: true; liberar: () => void } | { aceito: false; retryAfterSeconds: number };

/** Limitador por instância. A identidade de cliente deve vir do adaptador, nunca de X-Forwarded-For bruto. */
export function criarLimitadorProxy(config: LimitesProxy, now: () => number = Date.now) {
  const clients = new Map<string, { tokens: number; updated: number; active: number }>();
  const hosts = new Map<string, number>();
  let globalActive = 0;
  return {
    admitir(client: string, host: string): Admissao {
      const time = now();
      const prior = clients.get(client);
      const state = prior ?? { tokens: config.pico, updated: time, active: 0 };
      state.tokens = Math.min(config.pico, state.tokens + Math.max(0, time - state.updated) * config.requisicoesPorMinuto / 60000);
      state.updated = time;
      // Expira identidades inativas para impedir crescimento ilimitado do mapa.
      if (clients.size >= 10000) for (const [key, item] of clients) {
        if (item.active === 0 && time - item.updated > 60000) clients.delete(key);
      }
      if (!prior && clients.size >= 10000) return { aceito: false, retryAfterSeconds: 60 };
      clients.set(client, state);
      if (globalActive >= config.simultaneasGlobais || state.active >= config.simultaneasCliente || (hosts.get(host) ?? 0) >= config.simultaneasHost) {
        return { aceito: false, retryAfterSeconds: 1 };
      }
      if (state.tokens < 1) return { aceito: false, retryAfterSeconds: Math.max(1, Math.ceil((1 - state.tokens) * 60 / config.requisicoesPorMinuto)) };
      state.tokens--;
      state.active++;
      globalActive++;
      hosts.set(host, (hosts.get(host) ?? 0) + 1);
      let released = false;
      return { aceito: true, liberar() {
        if (released) return;
        released = true;
        state.active--;
        globalActive--;
        const count = (hosts.get(host) ?? 1) - 1;
        if (count) hosts.set(host, count); else hosts.delete(host);
      } };
    }
  };
}
