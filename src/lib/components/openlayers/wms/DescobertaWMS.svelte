<script lang="ts">
  import { onMount } from 'svelte';
  import Search from '@lucide/svelte/icons/search';
  import X from '@lucide/svelte/icons/x';
  import { catalogosWMS, type CatalogoWMS } from '#lib/inde/catalogos';
  import { lerCapabilities, camadasDoDocumento, filtrarCamadas, filtrarArvoreWMS, urlPublica, type CamadaDescoberta } from '#lib/ogc/wms/descoberta';
  import type { IWMSCapabilities, IWMSLayer } from '#lib/ogc/wms/wmsCapabilities';
  import { layerManager } from '#lib/shared/openlayers/shared.svelte';
  import { adicionarWMS } from '#lib/shared/openlayers/selecionadas';
  import type { CamadaWMS } from '#lib/shared/openlayers/camadas';
  import ArvoreWMS from './ArvoreWMS.svelte';
  import { get } from '#lib/request/get';

  let { dados, carregandoCatalogos, erroCatalogos, recarregarCatalogos }: {
    dados: unknown;
    carregandoCatalogos: boolean;
    erroCatalogos: string;
    recarregarCatalogos: () => void;
  } = $props();
  const catalogos = $derived(catalogosWMS(dados));
  let catalogoId = $state('');
  let capabilitiesUrl = $state('');
  let fonteCarregada = $state<CatalogoWMS>();
  let camadas = $state<CamadaDescoberta[]>([]);
  let carregandoCamadas = $state(false);
  let erroCamadas = $state('');
  let carregado = $state(false);
  let busca = $state('');
  let erroInclusao = $state('');
  let documento = $state.raw<IWMSCapabilities>();
  let requestId = 0;
  let layerController: AbortController | undefined;
  const escolhido = $derived(catalogos.find(item => item.id === catalogoId));
  const filtradas = $derived(filtrarCamadas(camadas, busca));
  const raizes = $derived(documento?.capability.layers ?? []);
  const arvore = $derived(filtrarArvoreWMS(raizes.length === 1 && !raizes[0].name ? raizes[0].layers : raizes, busca));
  const selecionadas = $derived(layerManager.selectedLayers.filter((entry): entry is CamadaWMS => entry.type === 'WMS'));

  function adicionarModelo(modelo: IWMSLayer) {
    const camada = camadas.find(item => item.nome === modelo.name);
    if (!camada || !documento || !fonteCarregada) return;
    erroInclusao = '';
    try { adicionarWMS(camada, documento, fonteCarregada); }
    catch (error) { erroInclusao = error instanceof Error ? error.message : 'Não foi possível adicionar a camada.'; }
  }
  function adicionadaNome(nome: string) {
    return selecionadas.some(entry => entry.wms?.serviceId === fonteCarregada?.capabilitiesUrl && entry.name === nome);
  }
  function limparCamadas() {
    layerController?.abort();
    requestId++;
    camadas = [];
    documento = undefined;
    fonteCarregada = undefined;
    erroInclusao = '';
    busca = '';
    erroCamadas = '';
    carregandoCamadas = false;
    carregado = false;
  }
  function selecionarCatalogo(event: Event) {
    catalogoId = (event.currentTarget as HTMLSelectElement).value;
    capabilitiesUrl = catalogos.find(item => item.id === catalogoId)?.capabilitiesUrl ?? '';
    limparCamadas();
  }
  function editarUrl(event: Event) {
    capabilitiesUrl = (event.currentTarget as HTMLInputElement).value;
    if (capabilitiesUrl !== escolhido?.capabilitiesUrl) catalogoId = '';
    limparCamadas();
  }
  function limparUrl() {
    catalogoId = '';
    capabilitiesUrl = '';
    limparCamadas();
  }
  async function carregarCamadas() {
    limparCamadas();
    const url = urlPublica(capabilitiesUrl.trim());
    if (!url) { erroCamadas = 'Informe uma URL HTTP ou HTTPS válida para GetCapabilities.'; return; }
    const catalogo = escolhido?.capabilitiesUrl === url ? escolhido : {
      id: url, instituicao: new URL(url).hostname,
      titulo: `Serviço externo — ${new URL(url).hostname}`, capabilitiesUrl: url
    };
    const controller = new AbortController();
    layerController = controller;
    const id = requestId;
    carregandoCamadas = true;
    try {
      const response = await get(catalogo.capabilitiesUrl, { signal: controller.signal });
      const parsed = lerCapabilities(await response.text(), catalogo.capabilitiesUrl);
      if (id === requestId) { documento = parsed; fonteCarregada = catalogo; camadas = camadasDoDocumento(parsed); carregado = true; }
    } catch (error) {
      if (id === requestId) erroCamadas = error instanceof Error ? error.message : 'Não foi possível listar as camadas.';
    } finally { if (id === requestId) carregandoCamadas = false; }
  }
  onMount(() => () => { requestId++; layerController?.abort(); });
</script>

<p class="mt-2 text-xs text-slate-600">Escolha um catálogo ou informe a URL GetCapabilities de outro serviço WMS.</p>
{#if carregandoCatalogos}<p role="status" class="mt-4">Carregando catálogos…</p>
{:else if erroCatalogos}<div role="alert" class="mt-4 text-red-700">{erroCatalogos}</div><button class="mt-2 rounded bg-teal-800 px-3 py-2 text-white" onclick={recarregarCatalogos}>Tentar novamente</button>
{:else if !catalogos.length}<p role="status" class="mt-4">Nenhum catálogo WMS disponível.</p>{/if}
<label for="catalogo" class="mt-4 block text-xs font-medium">Catálogo</label>
<select id="catalogo" class="mt-2 w-full text-xs rounded-lg border border-slate-300 bg-white p-3" value={catalogoId} disabled={carregandoCatalogos || !!erroCatalogos} onchange={selecionarCatalogo}>
  <option value="">Escolha um catálogo</option>
  {#each catalogos as item}<option value={item.id}>{item.titulo}</option>{/each}
</select>
<label for="capabilities-url" class="sr-only text-xs">URL WMS GetCapabilities</label>
<div class="mt-3 flex items-center gap-1">
  <input id="capabilities-url" type="url" placeholder="URL WMS GetCapabilities" class="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs" value={capabilitiesUrl} oninput={editarUrl} />
  <button type="button" aria-label="Listar camadas" title="Listar camadas" class="rounded p-2 text-teal-800 hover:bg-teal-50 disabled:opacity-40" disabled={!capabilitiesUrl.trim() || carregandoCamadas} onclick={carregarCamadas}><Search size={18} aria-hidden="true" /></button>
  <button type="button" aria-label="Limpar URL WMS" title="Limpar URL WMS" class="rounded p-2 text-slate-600 hover:bg-slate-100 disabled:opacity-40" disabled={!capabilitiesUrl} onclick={limparUrl}><X size={18} aria-hidden="true" /></button>
</div>
{#if carregandoCamadas}<p role="status" class="mt-5 text-xs">Carregando camadas…</p>
{:else if erroCamadas}<div role="alert" class="mt-5 text-xs"><p class="font-medium text-red-700">Não foi possível carregar as camadas.</p><p class="mt-1 break-words text-sm text-slate-600">{erroCamadas}</p></div><button class="mt-3 rounded bg-teal-800 px-3 py-2 text-white" onclick={carregarCamadas}>Tentar novamente</button>
{:else if carregado && !camadas.length}<p role="status" class="mt-5">Este catálogo não possui camadas disponíveis.</p>
{:else if !capabilitiesUrl}<p class="mt-5 text-xs text-slate-500">As camadas aparecerão aqui após escolher um catálogo ou informar uma URL.</p>{/if}
{#if carregado && camadas.length}
  <label for="busca" class="mt-5 block text-sm font-medium">Buscar camadas</label>
  <input id="busca" class="mt-2 w-full rounded-lg border border-slate-300 p-3 text-xs" type="search" placeholder="Título ou nome da camada" bind:value={busca} />
  <p role="status" class="mt-2 text-xs text-slate-500">{filtradas.length} de {camadas.length} camadas</p>
  {#if !filtradas.length}<p role="status" class="mt-4 text-sm">Nenhuma camada encontrada para esta busca.</p>{/if}
{/if}
<div class="mt-4">{#key busca}<ArvoreWMS raiz camadas={arvore} {busca} adicionar={adicionarModelo} adicionada={adicionadaNome} />{/key}</div>
{#if erroInclusao}<p role="alert" class="mt-3 text-sm text-red-700">{erroInclusao}</p>{/if}
