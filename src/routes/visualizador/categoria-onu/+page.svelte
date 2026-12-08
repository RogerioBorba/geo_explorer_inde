<script lang="ts">
  import { onMount } from 'svelte';
  import Mapa from '#lib/components/openlayers/map/MapaExplorador.svelte';
  import DescobertaWMS from '#lib/components/openlayers/wms/DescobertaWMS.svelte';
  import DescobertaWFS from '#lib/components/openlayers/wfs/DescobertaWFS.svelte';
  import { catalogosWMS } from '#lib/inde/catalogos';
  import { layerManager } from '#lib/shared/openlayers/shared.svelte';
  import CamadaSelecionada from '#lib/components/openlayers/selectLayers/CamadaSelecionada.svelte';
  import SecaoExpansivel from '#lib/components/ui/accordion/SecaoExpansivel.svelte';
  let dadosCatalogos = $state<unknown>([]);
  let carregandoCatalogos = $state(true);
  let erroCatalogos = $state('');
  let painelAberto = $state(true);
  let catalogController: AbortController | undefined;
  const selecionadas = $derived(layerManager.selectedLayers);
  async function carregarCatalogos() {
    catalogController?.abort();
    const controller = new AbortController();
    catalogController = controller;
    carregandoCatalogos = true;
    erroCatalogos = '';
    try {
      const response = await fetch('/api/inde/catalogos-servicos/ibge', { signal: controller.signal });
      if (!response.ok) throw new Error('Não foi possível carregar os catálogos.');
      const dados = await response.json();
      catalogosWMS(dados);
      dadosCatalogos = dados;
    } catch (error) {
      if (!controller.signal.aborted) erroCatalogos = error instanceof Error ? error.message : 'Não foi possível carregar os catálogos.';
    } finally { if (!controller.signal.aborted) carregandoCatalogos = false; }
  }
  onMount(() => {
    void carregarCatalogos();
    return () => catalogController?.abort();
  });
</script>
<svelte:head><title>Explorar camadas WMS e WFS | Geo_Explorer_INDE</title></svelte:head>
<div class="relative h-dvh bg-slate-50 text-slate-900">
  <main class="flex h-full">
    <aside id="painel-camadas" class="absolute inset-y-0 left-0 z-20 w-[min(380px,100vw)] overflow-y-auto border-r border-slate-200 bg-white p-4 md:relative md:shrink-0" class:hidden={!painelAberto} aria-label="Descoberta de camadas">
      <div class="mb-4 flex items-center justify-between border-b border-slate-200 pb-3">
        <a href="/" aria-label="Voltar para Home" class="rounded px-2 py-1 text-sm font-medium text-teal-800 hover:bg-teal-50">Home</a>
        <button aria-label="Esconder painel" aria-controls="painel-camadas" aria-expanded={painelAberto} onclick={() => painelAberto = false} class="rounded px-3 py-1 text-xl hover:bg-slate-100">×</button>
      </div>
      <h1 class="sr-only">Explorar camadas</h1>
      <SecaoExpansivel titulo="WMS — buscar camadas">
        <DescobertaWMS dados={dadosCatalogos} {carregandoCatalogos} {erroCatalogos} recarregarCatalogos={carregarCatalogos} />
      </SecaoExpansivel>
      <SecaoExpansivel titulo="WFS — buscar feições">
        <DescobertaWFS dados={dadosCatalogos} />
      </SecaoExpansivel>
      <section aria-label="Camadas selecionadas" class="mt-2">
        <SecaoExpansivel titulo="Camadas selecionadas">
        {#if !selecionadas.length}<p class="mt-2 text-sm text-slate-500">Nenhuma camada adicionada.</p>{/if}
        {#each selecionadas as entry (entry.id)}
          <CamadaSelecionada {entry} />
        {/each}
        </SecaoExpansivel>
      </section>
    </aside>
    <section class="relative h-full min-w-0 flex-1" aria-label="Área do mapa">
      {#if !painelAberto}<button aria-label="Mostrar painel" aria-controls="painel-camadas" aria-expanded={painelAberto} onclick={() => painelAberto = true} class="absolute left-12 top-3 z-10 rounded bg-white px-3 py-2 text-sm font-medium text-teal-800 shadow">Mostrar painel</button>{/if}
      <Mapa />
    </section>
  </main>
</div>
