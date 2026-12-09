export type GetOptions = RequestInit & { timeout?: number; proxyOrigin?: string };

/** Conta bytes efetivos, inclusive sem Content-Length, e cancela o corpo ao exceder o orçamento. */
export async function lerCorpoLimitado(response: Response, maxBytes: number, signal?: AbortSignal): Promise<Uint8Array<ArrayBuffer> | null> {
  if (!response.body) return null;
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  const abort = () => { void reader.cancel(signal?.reason).catch(() => {}); };
  signal?.addEventListener('abort', abort, { once: true });
  try {
    signal?.throwIfAborted();
    const declared = Number(response.headers.get('Content-Length'));
    if (declared > maxBytes) throw new Error('A resposta excede o limite de tamanho permitido.');
    while (true) {
      const { done, value } = await reader.read();
      signal?.throwIfAborted();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) throw new Error('A resposta excede o limite de tamanho permitido.');
      chunks.push(value);
    }
    const body = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) { body.set(chunk, offset); offset += chunk.byteLength; }
    return body;
  } catch (error) {
    await reader.cancel().catch(() => {});
    throw error;
  } finally {
    signal?.removeEventListener('abort', abort);
    reader.releaseLock();
  }
}

/** Mantém o prazo até o corpo completo; aborto do chamador nunca gera nova tentativa. */
export async function obterResposta(url: string | URL, options: GetOptions = {}, fetcher: typeof fetch = fetch): Promise<Response> {
  const { timeout = 65000, proxyOrigin, signal, ...init } = options;
  const target = new URL(url);
  const controller = new AbortController();
  const combined = signal ? AbortSignal.any([signal, controller.signal]) : controller.signal;
  const timer = setTimeout(() => controller.abort(new Error('O serviço excedeu o tempo limite.')), timeout);
  try {
    combined.throwIfAborted();
    let response: Response;
    try { response = await fetcher(target, { ...init, signal: combined }); }
    catch (error) {
      combined.throwIfAborted();
      if (!proxyOrigin || !(error instanceof TypeError)) throw error;
      const proxy = new URL('/api/get', proxyOrigin);
      proxy.searchParams.set('url', target.href);
      response = await fetcher(proxy, { ...init, signal: combined });
    }
    const body = await lerCorpoLimitado(response, 32 * 1024 * 1024, combined);
    combined.throwIfAborted();
    return new Response(body, { status: response.status, statusText: response.statusText, headers: response.headers });
  } finally { clearTimeout(timer); }
}
