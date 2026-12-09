<script lang="ts">
  import type Map from 'ol/Map';
  import type BaseLayer from 'ol/layer/Base';
  import { unByKey } from 'ol/Observable';
  import type MapBrowserEvent from 'ol/MapBrowserEvent';
  import Info from '@lucide/svelte/icons/info';
  import X from '@lucide/svelte/icons/x';
  import { layerManager } from '#lib/shared/openlayers/shared.svelte';
  import { atributosFeicao, lerInformacoes, type AtributoFeicao } from '#lib/ogc/informacoes';
  import { get } from '#lib/request/get';
  import { urlConsultaWMS } from './consultaWMS';
  import { tabelaAtributos } from './tabelaAtributos';

  let { mapa, camadas }: { mapa: Map | undefined; camadas: ReadonlyMap<string, { layer: BaseLayer }> } = $props();
  interface Resultado {
    id: string;
    titulo: string;
    protocolo: 'WMS' | 'WFS';
    origem: string;
    estado: 'carregando' | 'pronto' | 'erro' | 'indisponivel';
    feicoes: AtributoFeicao[][];
  }
  let ativo = $state(false);
  let aberto = $state(false);
  let resultados = $state<Resultado[]>([]);
  let pedido: AbortController | undefined;
  let botao: HTMLButtonElement;
  const selecao = $derived(layerManager.selectedLayers.map(entry => entry.id).join('\n'));

  function limpar() {
    pedido?.abort();
    pedido = undefined;
    aberto = false;
    resultados = [];
  }

  function fechar() { ativo = false; limpar(); botao?.focus(); }
  function alternar() { ativo = !ativo; limpar(); }

  function habilitarRolagem(elemento: HTMLDivElement) {
    const atualizar = () => {
      if (elemento.scrollWidth > elemento.clientWidth) elemento.tabIndex = 0;
      else elemento.removeAttribute('tabindex');
    };
    const observer = new ResizeObserver(atualizar);
    observer.observe(elemento);
    if (elemento.firstElementChild) observer.observe(elemento.firstElementChild);
    return { destroy: () => observer.disconnect() };
  }

  async function consultar(event: MapBrowserEvent<PointerEvent | KeyboardEvent | WheelEvent>) {
    const map = mapa;
    if (!ativo || !map) return;
    limpar();
    const controller = new AbortController();
    pedido = controller;
    aberto = true;
    const entradas = [...layerManager.selectedLayers];
    const locais = new globalThis.Map<string, AtributoFeicao[][]>();
    const vistas = new globalThis.Map<string, Set<unknown>>();
    map.forEachFeatureAtPixel(event.pixel, (feature, layer) => {
      const entry = entradas.find(item => item.type === 'WFS' && camadas.get(item.id)?.layer === layer);
      if (!entry) return;
      const conjunto = vistas.get(entry.id) ?? new Set<unknown>();
      if (conjunto.has(feature)) return;
      conjunto.add(feature); vistas.set(entry.id, conjunto);
      const geometria = 'getGeometryName' in feature ? feature.getGeometryName() : 'geometry';
      const rows = atributosFeicao(feature.getProperties(), geometria, feature.getId());
      locais.set(entry.id, [...(locais.get(entry.id) ?? []), rows]);
    }, { hitTolerance: 6, layerFilter: layer => entradas.some(entry => entry.type === 'WFS' && camadas.get(entry.id)?.layer === layer) });
    resultados = entradas.map(entry => ({ id: entry.id, titulo: entry.title, protocolo: entry.type, origem: entry.type === 'WMS' ? entry.wms.origem : entry.wfs.origem,
      estado: entry.type === 'WFS' ? 'pronto' : entry.wms.consulta ? 'carregando' : 'indisponivel', feicoes: locais.get(entry.id) ?? [] }));
    const resolucao = map.getView().getResolution();
    const projecao = map.getView().getProjection().getCode();
    // Limita os pedidos simultâneos para compartilhar o transporte com carregamentos do mapa.
    const fila = entradas.filter(entry => entry.type === 'WMS' && entry.wms.consulta);
    async function proxima() {
      while (fila.length && !controller.signal.aborted) {
        const entry = fila.shift();
        if (!entry || entry.type !== 'WMS') continue;
        try {
          const url = resolucao === undefined ? undefined : urlConsultaWMS(entry.name, entry.wms, event.coordinate, resolucao, projecao);
          if (!url) throw new Error('Ponto inválido para consulta.');
          const response = await get(url, { signal: controller.signal, timeout: 20000, headers: { Accept: entry.wms.consulta!.formato } });
          const texto = await response.text();
          controller.signal.throwIfAborted();
          const feicoes = lerInformacoes(texto, entry.wms.consulta!.formato);
          resultados = resultados.map(item => item.id === entry.id ? { ...item, estado: 'pronto', feicoes } : item);
        } catch {
          if (!controller.signal.aborted) resultados = resultados.map(item => item.id === entry.id ? { ...item, estado: 'erro' } : item);
        }
      }
    }
    await Promise.all([proxima(), proxima(), proxima()]);
  }

  $effect(() => { selecao; limpar(); });
  $effect(() => {
    const elemento = mapa?.getTargetElement();
    if (!elemento) return;
    elemento.style.cursor = ativo ? 'crosshair' : '';
    return () => { elemento.style.cursor = ''; };
  });
  $effect(() => {
    if (!mapa) return;
    const key = mapa.on('singleclick', event => { void consultar(event); });
    return () => { unByKey(key); pedido?.abort(); };
  });
</script>

<button bind:this={botao} type="button" aria-label="Consultar informações" title="Consultar informações" aria-pressed={ativo} onclick={alternar}
  class="absolute right-3 top-3 z-5 flex h-5 w-5 items-center justify-center rounded border border-teal-800 bg-green-300 text-teal-900 shadow hover:bg-teal-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
  class:!bg-teal-800={ativo} class:!text-white={ativo}><Info size={22} /></button>
{#if ativo && !aberto}<p role="status" class="pointer-events-none absolute right-3 top-16 z-10 max-w-[min(320px,90%)] rounded bg-white/95 p-3 text-sm text-teal-900 shadow">Clique em uma feição no mapa para consultar seus atributos.</p>{/if}
{#if aberto}
  <section aria-label="Informações do ponto" class="absolute right-3 top-16 z-10 max-h-[calc(100%-5rem)] w-[min(720px,calc(100%-1.5rem))] overflow-auto rounded border border-slate-200 bg-white p-4 text-sm text-slate-900 shadow-lg">
    <div class="mb-3 flex items-center justify-between gap-3"><h2 class="font-semibold">Informações do ponto</h2><button type="button" aria-label="Fechar informações" onclick={fechar} class="rounded p-2 hover:bg-slate-100 focus-visible:outline-2"><X size={18} /></button></div>
    {#if !resultados.length}<p role="status">Adicione uma camada para consultar suas informações.</p>{/if}
    {#each resultados as resultado (resultado.id)}
      <section class="mb-4 border-t border-slate-200 pt-3" aria-label={`Informações de ${resultado.titulo}`}>
        <h3 class="break-words font-semibold">{resultado.titulo}</h3>
        <p class="mb-2 break-words text-xs text-slate-600">{resultado.protocolo} · {resultado.origem}</p>
        {#if resultado.protocolo === 'WFS'}<p class="mb-2 text-xs text-slate-600">Consulta local: somente feições já carregadas no mapa.</p>{/if}
        {#if resultado.estado === 'carregando'}<p role="status">Consultando…</p>
        {:else if resultado.estado === 'erro'}<p role="status" class="text-red-800">Não foi possível consultar esta camada.</p>
        {:else if resultado.estado === 'indisponivel'}<p>Esta camada não oferece consulta WMS em formato compatível.</p>
        {:else if !resultado.feicoes.length}<p role="status">Nenhuma feição encontrada neste ponto.</p>
        {:else}
          {@const tabela = tabelaAtributos(resultado.feicoes)}
          {#if !tabela.colunas.length}<p>As feições encontradas não possuem atributos alfanuméricos.</p>
          {:else}
            <div use:habilitarRolagem role="region" aria-label={`Tabela de atributos de ${resultado.titulo}`} class="mt-2 max-w-full overflow-x-auto rounded border border-slate-200 focus-visible:outline-2 focus-visible:outline-teal-700">
              <table aria-label={`Atributos de ${resultado.titulo}`} class="w-max min-w-full border-collapse text-left text-sm">
                <thead class="bg-slate-100 text-slate-700">
                  <tr><th scope="col" class="border-b border-r border-slate-200 px-2 py-1.5 font-semibold">Feição</th>{#each tabela.colunas as coluna}<th scope="col" class="min-w-32 max-w-60 border-b border-r border-slate-200 px-2 py-1.5 font-semibold [overflow-wrap:anywhere]">{coluna}</th>{/each}</tr>
                </thead>
                <tbody>
                  {#each tabela.linhas as valores, indice}
                    <tr class="even:bg-slate-50">
                      <th scope="row" class="border-b border-r border-slate-200 px-2 py-1.5 align-top font-medium text-slate-600">{indice + 1}</th>
                      {#each valores as valor}<td class="min-w-32 max-w-60 whitespace-pre-wrap border-b border-r border-slate-200 px-2 py-1.5 align-top [overflow-wrap:anywhere]">{valor}</td>{/each}
                    </tr>
                  {/each}
                </tbody>
              </table>
            </div>
          {/if}
          {#if resultado.protocolo === 'WMS'}<p class="mt-2 text-xs text-slate-600">Até 10 feições por camada nesta consulta.</p>{/if}
        {/if}
      </section>
    {/each}
  </section>
{/if}
