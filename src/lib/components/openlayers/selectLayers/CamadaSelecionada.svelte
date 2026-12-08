<script lang="ts">
  import { onDestroy } from 'svelte';
  import BookOpen from '@lucide/svelte/icons/book-open';
  import ChartNoAxesColumn from '@lucide/svelte/icons/chart-no-axes-column';
  import X from '@lucide/svelte/icons/x';
  import LoaderCircle from '@lucide/svelte/icons/loader-circle';
  import Palette from '@lucide/svelte/icons/palette';
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import ArrowUp from '@lucide/svelte/icons/arrow-up';
  import ArrowDown from '@lucide/svelte/icons/arrow-down';
  import EstiloCamadaWFS from './EstiloCamadaWFS.svelte';
  import ProgressoWFS from './ProgressoWFS.svelte';
  import { ESTILO_VETORIAL_PADRAO } from '#lib/shared/estiloVetorial';
  import type { CamadaSelecionada } from '#lib/shared/openlayers/camadas';
  import { tituloFeicao } from '#lib/ogc/wfs/descoberta';
  import { removerCamada, estilizarWFS, moverCamada } from '#lib/shared/openlayers/selecionadas';
  import { layerManager } from '#lib/shared/openlayers/shared.svelte';
  import { urlDoMetadado } from '#lib/metadata/link';
  import { get } from '#lib/request/get';
  let { entry }: { entry: CamadaSelecionada } = $props();
  const wms = $derived(entry.type === 'WMS' ? entry : undefined);
  const wfs = $derived(entry.type === 'WFS' ? entry.wfs : undefined);
  const titulo = $derived(wfs ? tituloFeicao({ nome: entry.name, titulo: entry.title, quantidade: wfs.quantidade, contando: wfs.contando }) : entry.title);
  const origem = $derived(wms?.wms?.origem ?? wfs?.origem);
  const indice = $derived(layerManager.selectedLayers.findIndex(item => item.id === entry.id));
  let recolhida = $state(false);
  let legendaAberta = $state(false);
  let estiloAberto = $state(false);
  let erroLegenda = $state(false);
  let carregandoLegenda = $state(false);
  let imagemLegenda = $state('');
  let estiloLegenda = $state('');
  let pedidoLegenda: AbortController | undefined;
  let legendasPorEstilo = $derived((wms?.styles ?? []).flatMap(style =>
    style.legendURLs
      .filter(legend => ['image/png', 'image/jpeg', 'image/gif', 'image/webp'].includes(legend.format.toLowerCase()))
      .map(legend => ({ estilo: style.name, rotulo: style.title || style.name, url: legend.href }))
  ));

  function limparImagemLegenda() {
    pedidoLegenda?.abort();
    pedidoLegenda = undefined;
    if (imagemLegenda) URL.revokeObjectURL(imagemLegenda);
    imagemLegenda = '';
    carregandoLegenda = false;
  }

  function limparLegenda() {
    limparImagemLegenda();
    estiloLegenda = '';
  }

  async function carregarLegenda(url: string) {
    limparImagemLegenda();
    erroLegenda = false;
    carregandoLegenda = true;
    const controller = new AbortController();
    pedidoLegenda = controller;
    try {
      const response = await get(url, { signal: controller.signal, headers: { Accept: 'image/png, image/jpeg, image/gif, image/webp' } });
      const blob = await response.blob();
      if (!controller.signal.aborted) imagemLegenda = URL.createObjectURL(blob);
    } catch {
      if (!controller.signal.aborted) erroLegenda = true;
    } finally {
      if (pedidoLegenda === controller) {
        pedidoLegenda = undefined;
        carregandoLegenda = false;
      }
    }
  }

  function escolherEstilo(event: Event) {
    estiloLegenda = (event.currentTarget as HTMLSelectElement).value;
    const legenda = legendasPorEstilo.find(item => item.estilo === estiloLegenda);
    if (legenda) void carregarLegenda(legenda.url);
    else limparImagemLegenda();
  }

  async function alternarLegenda() {
    if (legendaAberta) {
      legendaAberta = false;
      limparLegenda();
      return;
    }
    legendaAberta = true;
    erroLegenda = false;
    if (legendasPorEstilo.length === 1) {
      estiloLegenda = legendasPorEstilo[0].estilo;
      void carregarLegenda(legendasPorEstilo[0].url);
    } else if (legendasPorEstilo.length === 0 && wms?.wms?.legenda) void carregarLegenda(wms.wms.legenda);
  }

  onDestroy(limparLegenda);
</script>
<article aria-label={`Camada selecionada ${entry.title}`} class="border-b border-slate-200 py-2">
  <div class="flex items-center gap-1">
    <button type="button" aria-label={`${recolhida ? 'Expandir' : 'Recolher'} ${entry.title}`} aria-expanded={!recolhida} aria-controls={`detalhes-${entry.id}`} class="flex min-w-0 flex-1 items-center gap-1 rounded py-1 text-left text-sm text-slate-800 hover:bg-slate-50" onclick={() => recolhida = !recolhida}>
      {#if recolhida}<ChevronRight size={16} class="shrink-0" aria-hidden="true" />{:else}<ChevronDown size={16} class="shrink-0" aria-hidden="true" />{/if}
      <span class="min-w-0 break-words">{titulo}</span>
    </button>
    {#if wfs?.contando}<LoaderCircle size={16} class="shrink-0 animate-spin motion-reduce:animate-none text-teal-800" aria-label={`Contando feições selecionadas de ${entry.title}`} role="status" />{/if}
    <button type="button" aria-label={`Mover ${entry.title} para cima`} title="Mover para cima" disabled={indice <= 0} class="shrink-0 rounded p-2 text-slate-600 hover:bg-slate-100 disabled:opacity-30" onclick={() => moverCamada(entry.id, -1)}><ArrowUp size={16} aria-hidden="true" /></button>
    <button type="button" aria-label={`Mover ${entry.title} para baixo`} title="Mover para baixo" disabled={indice < 0 || indice >= layerManager.selectedLayers.length - 1} class="shrink-0 rounded p-2 text-slate-600 hover:bg-slate-100 disabled:opacity-30" onclick={() => moverCamada(entry.id, 1)}><ArrowDown size={16} aria-hidden="true" /></button>
    <button aria-label={`Remover ${entry.title} do mapa`}
       title="Remover camada" class="shrink-0 rounded p-2 text-slate-600 hover:bg-slate-100"
       onclick={() => removerCamada(entry.id)}><X size={16} /></button>
  </div>
  {#if wfs?.carregando}<p role="status" aria-label={`Carregamento de ${entry.title}`} class="mt-2 flex items-center gap-2 text-xs text-teal-800"><LoaderCircle size={14} class="animate-spin motion-reduce:animate-none" aria-hidden="true" />Carregando feições…</p>{/if}
  {#if wfs && (wfs.carregando || wfs.recebidas !== undefined)}<ProgressoWFS titulo={entry.title} recebidas={wfs.recebidas} total={wfs.quantidade} carregando={wfs.carregando} />{/if}
  <div id={`detalhes-${entry.id}`} hidden={recolhida}>
  <div class="flex items-center gap-1">
    <p class="min-w-0 flex-1 truncate text-xs text-slate-500" title={origem}>{entry.type} · {origem}</p>
    {#if entry.metadata?.href}<a href={urlDoMetadado(entry.metadata.href)} target="_blank" rel="noopener noreferrer" aria-label={`Metadados de ${entry.title}`} title="Abrir metadados" class="rounded p-2 text-teal-800 hover:bg-teal-50"><BookOpen size={16} /></a>{/if}
    {#if wms}<button aria-label={`Legenda de ${entry.title}`}
       aria-expanded={legendaAberta} title="Abrir legenda"
       class="rounded p-2 text-teal-800 hover:bg-teal-50"
       onclick={alternarLegenda}><ChartNoAxesColumn size={16} /></button>{/if}
    {#if wfs}<button type="button" aria-label={`Estilizar ${entry.title}`} title="Estilizar camada" aria-expanded={estiloAberto} aria-controls={`estilo-${entry.id}`} class="rounded p-2 text-teal-800 hover:bg-teal-50" onclick={() => estiloAberto = !estiloAberto}><Palette size={16} aria-hidden="true" /></button>{/if}
  </div>
  {#if wfs && estiloAberto}<div id={`estilo-${entry.id}`}><EstiloCamadaWFS titulo={entry.title} estilo={wfs.estilo ?? ESTILO_VETORIAL_PADRAO} alterar={(estilo) => estilizarWFS(entry.id, estilo)} /></div>{/if}
  {#if legendaAberta && wms}
    {#if legendasPorEstilo.length === 1}
      <p class="mt-2 text-xs text-slate-600">Legenda do estilo {legendasPorEstilo[0].rotulo}</p>
    {:else if legendasPorEstilo.length > 1}
      <label class="mt-2 block text-xs text-slate-600" for={`estilo-legenda-${entry.id}`}>Estilo da legenda de {entry.title}</label>
      <select id={`estilo-legenda-${entry.id}`} class="mt-1 w-full rounded border border-slate-300 bg-white p-2 text-sm" value={estiloLegenda} onchange={escolherEstilo}>
        <option value="">Escolha um estilo</option>
        {#each legendasPorEstilo as legenda}
          <option value={legenda.estilo}>{legenda.rotulo}</option>
        {/each}
      </select>
    {/if}
    {#if !wms.wms?.legenda && legendasPorEstilo.length === 0}<p role="status" class="mt-2 text-sm text-slate-500">Legenda não disponível.</p>
    {:else if legendasPorEstilo.length > 1 && !estiloLegenda}<p role="status" class="mt-2 text-sm text-slate-500">Escolha um estilo para ver a legenda.</p>
    {:else if carregandoLegenda}<p role="status" class="mt-2 text-sm text-slate-500">Carregando legenda...</p>
    {:else if erroLegenda}<p role="status" class="mt-2 text-sm text-slate-500">Não foi possível carregar a legenda.</p>
    {:else if imagemLegenda}<img src={imagemLegenda} alt={`Legenda de ${entry.title}`} class="mt-3 max-w-full" onerror={() => erroLegenda = true} />{/if}
  {/if}
  </div>
</article>
