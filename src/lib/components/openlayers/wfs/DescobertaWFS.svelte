<script lang="ts">
  import Filter from '@lucide/svelte/icons/filter';
  import FiltrosWFS from './FiltrosWFS.svelte';
  import type { FiltrosWFS as OpcoesFiltroWFS, EdicaoFiltroWFS } from '#lib/ogc/wfs/filtros';
  import { onMount } from 'svelte';
  import LoaderCircle from '@lucide/svelte/icons/loader-circle';
  import Search from '@lucide/svelte/icons/search';
  import X from '@lucide/svelte/icons/x';
  import BookOpen from '@lucide/svelte/icons/book-open';
  import Layers2 from '@lucide/svelte/icons/layers-2';
  import { urlDoMetadado } from '#lib/metadata/link';
  import { catalogosWFS, type CatalogoWMS } from '#lib/inde/catalogos';
  import { lerWFS, quantidadeWFS, tituloFeicao, urlGetFeature, type DocumentoWFS, type FeicaoWFS } from '#lib/ogc/wfs/descoberta';
  import { urlPublica } from '#lib/ogc/wms/descoberta';
  import { get } from '#lib/request/get';
  import { adicionarWFS, atualizarQuantidadeWFS } from '#lib/shared/openlayers/selecionadas';
  import { layerManager } from '#lib/shared/openlayers/shared.svelte';
  let { dados }: { dados: unknown } = $props();
  const catalogos = $derived(catalogosWFS(dados));
  let catalogoId = $state('');
  let url = $state('');
  let busca = $state('');
  let documento = $state<DocumentoWFS>();
  let fonte = $state<CatalogoWMS>();
  let carregando = $state(false);
  let erro = $state('');
  let editando = $state<FeicaoWFS>();
  let filtros = $state<Record<string, OpcoesFiltroWFS>>({});
  let rascunhos = $state<Record<string, EdicaoFiltroWFS>>({});
  const contagens = new Map<string, AbortController>();
  let controller: AbortController | undefined;
  const filtradas = $derived(documento?.feicoes.filter(feicao => `${feicao.titulo} ${feicao.nome}`.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().includes(busca.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase())) ?? []);
  function cancelarContagens() {
    controller?.abort();
    for (const pedido of contagens.values()) pedido.abort();
    contagens.clear();
    if (documento && fonte) for (const feicao of documento.feicoes) if (feicao.contando) atualizarQuantidadeWFS(fonte.capabilitiesUrl, feicao.nome, undefined, filtros[feicao.nome]);
  }
  function limpar() { cancelarContagens(); editando = undefined; filtros = {}; rascunhos = {}; documento = undefined; fonte = undefined; erro = ''; busca = ''; carregando = false; }
  function limparUrl() { limpar(); catalogoId = ''; url = ''; }
  function selecionar(event: Event) { limpar(); catalogoId = (event.currentTarget as HTMLSelectElement).value; url = catalogos.find(item => item.id === catalogoId)?.capabilitiesUrl ?? ''; }
  async function listar() {
    limpar();
    const endereco = urlPublica(url.trim());
    if (!endereco) { erro = 'Informe uma URL HTTP ou HTTPS válida para GetCapabilities.'; return; }
    const origem = catalogos.find(item => item.id === catalogoId && item.capabilitiesUrl === endereco) ?? { id: endereco, titulo: `Serviço externo — ${new URL(endereco).hostname}`, instituicao: new URL(endereco).hostname, capabilitiesUrl: endereco };
    const pedido = new AbortController(); controller = pedido; carregando = true;
    try {
      const resposta = await get(endereco, { signal: pedido.signal });
      const doc = lerWFS(await resposta.text(), endereco);
      if (pedido.signal.aborted) return;
      documento = { ...doc, feicoes: doc.feicoes.map(feicao => ({ ...feicao, contando: true })) }; fonte = origem;
      // Três consultas simultâneas evitam disparar todo o catálogo de uma vez.
      let proxima = 0;
      await Promise.all(Array.from({ length: Math.min(3, doc.feicoes.length) }, async () => {
        while (proxima < doc.feicoes.length && !pedido.signal.aborted) {
          const index = proxima++;
          if (documento?.feicoes[index].contando) await contarFeicao(doc.feicoes[index].nome);
        }
      }));
    } catch (error) { if (!pedido.signal.aborted) erro = error instanceof Error ? error.message : 'Não foi possível listar as feições.'; }
    finally { if (!pedido.signal.aborted) carregando = false; }
  }
  async function contarFeicao(nome: string, substituir = false) {
    if (!documento || !fonte || (contagens.has(nome) && !substituir)) return;
    contagens.get(nome)?.abort();
    const pedido = new AbortController(); contagens.set(nome, pedido);
    const doc = documento;
    const origem = fonte;
    const index = doc.feicoes.findIndex(feicao => feicao.nome === nome);
    if (index < 0) { contagens.delete(nome); return; }
    const opcoes = filtros[nome];
    doc.feicoes[index] = { ...doc.feicoes[index], quantidade: undefined, contando: true };
    let quantidade: number | undefined;
    try {
      const resposta = await get(urlGetFeature({ ...doc, filtros: opcoes }, nome, true), { signal: pedido.signal });
      quantidade = quantidadeWFS(await resposta.text());
      if (quantidade !== undefined) quantidade = Math.min(quantidade, opcoes?.count ?? Infinity);
    } catch { /* Falha de contagem não impede a inclusão no mapa. */ }
    finally {
      if (!pedido.signal.aborted && documento === doc && contagens.get(nome) === pedido) {
        doc.feicoes[index] = { ...doc.feicoes[index], quantidade, contando: false };
        atualizarQuantidadeWFS(origem.capabilitiesUrl, nome, quantidade, opcoes);
      }
      if (contagens.get(nome) === pedido) contagens.delete(nome);
    }
  }
  function adicionar(feicao: FeicaoWFS) {
    if (documento && fonte) adicionarWFS(feicao, { ...documento, filtros: filtros[feicao.nome] }, fonte);
  }
  function salvarFiltros(valor: OpcoesFiltroWFS) {
    if (!editando) return;
    const nome = editando.nome;
    if (valor.edicao) rascunhos[nome] = valor.edicao;
    if (valor.count !== undefined || valor.bbox || valor.filter) filtros[nome] = valor;
    else delete filtros[nome];
    editando = undefined;
    void contarFeicao(nome, true);
  }
  function adicionada(feicao: FeicaoWFS) { return layerManager.selectedLayers.some(entry => entry.id === `WFS:${fonte?.capabilitiesUrl}#${encodeURIComponent(feicao.nome)}`); }
  onMount(() => cancelarContagens);
</script>
<p class="mt-2 text-xs text-slate-600">Escolha um catálogo ou informe a URL GetCapabilities de outro serviço WFS.</p>
<label for="catalogo-wfs" class="mt-4 block text-xs font-medium">Instituição e serviço WFS</label>
<select id="catalogo-wfs" class="mt-2 w-full rounded-lg border border-slate-300 bg-white p-3 text-xs" value={catalogoId} onchange={selecionar}>
  <option value="">Escolha um catálogo</option>
  {#each catalogos as item}<option value={item.id}>{item.titulo}</option>{/each}
</select>
{#if !catalogos.length}<p class="mt-2 text-xs">Nenhum catálogo WFS disponível.</p>{/if}
<label for="url-wfs" class="sr-only">URL WFS GetCapabilities</label>
<div class="mt-3 flex items-center gap-1">
  <input id="url-wfs" type="url" class="min-w-0 flex-1 rounded border border-slate-300 p-2 text-xs" placeholder="URL WFS GetCapabilities" bind:value={url} oninput={() => { limpar(); catalogoId = ''; }} />
  <button type="button" aria-label="Listar feições" title="Listar feições" class="rounded p-2 text-teal-800 hover:bg-teal-50 disabled:opacity-40" disabled={!url.trim() || carregando} onclick={listar}><Search size={18} aria-hidden="true" /></button>
  <button type="button" aria-label="Limpar URL WFS" title="Limpar URL WFS" class="rounded p-2 text-slate-600 hover:bg-slate-100 disabled:opacity-40" disabled={!url} onclick={limparUrl}><X size={18} aria-hidden="true" /></button>
</div>
{#if carregando}<p role="status" class="mt-2 text-xs">Carregando feições e quantidades…</p>{/if}
{#if erro}<p role="alert" class="mt-2 text-xs text-red-700">{erro}</p><button class="mt-2 text-xs text-teal-800" onclick={listar}>Tentar novamente WFS</button>{/if}
{#if documento}
  {#if !documento.feicoes.length}<p role="status" class="mt-3 text-xs">Este catálogo não possui feições disponíveis.</p>
  {:else}
    <label for="busca-wfs" class="mt-4 block text-xs font-medium">Buscar feições</label>
    <input id="busca-wfs" type="search" class="mt-2 w-full rounded border border-slate-300 p-2" bind:value={busca} />
    {#if !filtradas.length}<p role="status" class="mt-2 text-xs">Nenhuma feição encontrada para esta busca.</p>{/if}
    {#each filtradas as feicao (feicao.nome)}
      <div class="border-b border-slate-200 py-2">
        <div class="flex min-w-0 items-center gap-2">
        <h3 class="min-w-0 flex-1 break-words text-xs" aria-busy={feicao.contando}>{tituloFeicao(feicao)}</h3>
        <div class="flex shrink-0 items-center gap-1">
        {#if feicao.contando}<LoaderCircle size={16} class="shrink-0 animate-spin motion-reduce:animate-none text-teal-800" aria-label={`Contando feições de ${feicao.titulo}`} role="status" />{/if}
        {#if feicao.metadado}<a href={urlDoMetadado(feicao.metadado)} target="_blank" rel="noopener noreferrer" aria-label={`Metadados de ${feicao.titulo}`} title="Abrir metadados" class="rounded p-2 text-teal-800 hover:bg-teal-50"><BookOpen size={16} aria-hidden="true" /></a>{/if}
        {#if documento.version.startsWith('2.')}
          <button type="button" aria-label={`Filtrar ${feicao.titulo}`} title={adicionada(feicao) ? 'Remova a camada para alterar os filtros' : 'Configurar filtros WFS'} class="rounded p-2 text-teal-800 hover:bg-teal-50 disabled:opacity-40" disabled={adicionada(feicao)} onclick={() => editando = feicao}><Filter size={16} aria-hidden="true" /></button>
        {/if}
        <button type="button" aria-label={`Adicionar ${feicao.titulo} ao mapa`} title={adicionada(feicao) ? 'Feição já adicionada ao mapa' : 'Adicionar feição ao mapa'} class="rounded p-2 text-teal-800 hover:bg-teal-50 disabled:opacity-40" disabled={adicionada(feicao)} onclick={() => adicionar(feicao)}><Layers2 size={16} fill="currentColor" aria-hidden="true" /></button>
        </div>
        </div>
        {#if filtros[feicao.nome]}<p class="mt-1 text-xs text-teal-800">Filtros ativos</p>{/if}
      </div>
    {/each}
  {/if}
{/if}

{#if editando && documento}
  <FiltrosWFS titulo={editando.titulo} nomeFeicao={editando.nome} {documento} filtros={{ ...filtros[editando.nome], edicao: rascunhos[editando.nome] ?? filtros[editando.nome]?.edicao }} fechar={() => editando = undefined} salvar={salvarFiltros} />
{/if}
