<script lang="ts">
  import { onMount } from 'svelte';
  import { lerLimitesWFS, filtroAtributo, filtroEspacial, RELACOES_ESPACIAIS, type CampoWFS, type EdicaoFiltroWFS, type GeometriaFiltro, type FiltrosWFS } from '#lib/ogc/wfs/filtros';
  import { lerEsquemaWFS } from '#lib/ogc/wfs/esquema';
  import { urlDescribeFeatureType, type DocumentoWFS } from '#lib/ogc/wfs/descoberta';
  import { get } from '#lib/request/get';
  import FiltroAtributoWFS from './FiltroAtributoWFS.svelte';
  import MapaFiltroWFS from './MapaFiltroWFS.svelte';

  let { titulo, nomeFeicao, documento, filtros, salvar, fechar }: { titulo: string; nomeFeicao: string; documento: DocumentoWFS; filtros?: FiltrosWFS; salvar: (valor: FiltrosWFS) => void; fechar: () => void } = $props();
  const abas = [{ id: 'bbox', titulo: 'Retângulo envolvente' }, { id: 'atributos', titulo: 'Atributos' }, { id: 'espacial', titulo: 'Relação espacial' }] as const;
  function vazio(): EdicaoFiltroWFS { return { aba: 'bbox', aplicar: false, bbox: '', campo: '', operador: '', valor: '', propriedade: '', relacao: '', geometria: undefined }; }
  let dialog: HTMLDialogElement;
  let count = $state('');
  let edicao = $state<EdicaoFiltroWFS>(vazio());
  let campos = $state<CampoWFS[]>([]);
  let carregando = $state(false);
  let erroEsquema = $state('');
  let erro = $state('');
  let controller: AbortController | undefined;
  const atributos = $derived(campos.filter(c => c.tipo !== 'geometria'));
  const geometricos = $derived(campos.filter(c => c.tipo === 'geometria'));
  const relacoes = $derived(RELACOES_ESPACIAIS.filter(op => documento.relacoes?.includes(op.id)));
  const geometriaBbox = $derived.by((): GeometriaFiltro | undefined => {
    try {
      const coords = lerLimitesWFS('', edicao.bbox).bbox;
      if (!coords) return undefined;
      const [o, s, l, n] = coords;
      return { tipo: 'Polygon', coordenadas: [[o,s],[l,s],[l,n],[o,n],[o,s]] };
    } catch { return undefined; }
  });
  async function carregarEsquema() {
    controller?.abort();
    const pedido = new AbortController(); controller = pedido;
    carregando = true; erroEsquema = ''; campos = [];
    try {
      const resposta = await get(urlDescribeFeatureType(documento, nomeFeicao), { signal: pedido.signal });
      const texto = await resposta.text();
      if (pedido.signal.aborted) return;
      campos = lerEsquemaWFS(texto, nomeFeicao);
    } catch (e) {
      if (!pedido.signal.aborted) erroEsquema = `Não foi possível consultar o esquema de atributos. ${e instanceof Error ? e.message : ''}`;
    } finally { if (!pedido.signal.aborted) carregando = false; }
  }
  function trocar(aba: EdicaoFiltroWFS['aba']) { edicao.aba = aba; edicao.aplicar = true; erro = ''; }
  function teclado(event: KeyboardEvent, indice: number) {
    let proximo = indice;
    if (event.key === 'ArrowRight') proximo = (indice + 1) % abas.length;
    else if (event.key === 'ArrowLeft') proximo = (indice + abas.length - 1) % abas.length;
    else if (event.key === 'Home') proximo = 0;
    else if (event.key === 'End') proximo = abas.length - 1;
    else return;
    event.preventDefault(); trocar(abas[proximo].id);
    (event.currentTarget as HTMLElement).parentElement?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[proximo]?.focus();
  }
  function retangulo(geometria?: GeometriaFiltro) {
    if (!geometria) { edicao.bbox = ''; return; }
    const xs = geometria.coordenadas.map(p => p[0]), ys = geometria.coordenadas.map(p => p[1]);
    edicao.bbox = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)].join(',');
    edicao.aplicar = true;
  }
  function aplicar(event: SubmitEvent) {
    event.preventDefault(); erro = '';
    try {
      const valor = lerLimitesWFS(count, edicao.aplicar && edicao.aba === 'bbox' ? edicao.bbox : '');
      if (edicao.aplicar) {
        if (edicao.aba === 'bbox' && !valor.bbox) throw new Error('Desenhe ou informe o retângulo envolvente.');
        if (edicao.aba === 'atributos') {
          const campo = atributos.find(c => c.referencia === edicao.campo);
          if (!campo || !documento.comparacoes?.includes(edicao.operador)) throw new Error('Escolha um campo e um operador anunciados pelo serviço.');
          valor.filter = filtroAtributo(campo, edicao.operador, edicao.valor);
        }
        if (edicao.aba === 'espacial') {
          const campo = geometricos.find(c => c.referencia === edicao.propriedade);
          if (!campo || !relacoes.some(op => op.id === edicao.relacao) || !edicao.geometria) throw new Error('Escolha a propriedade, a relação espacial e desenhe a geometria.');
          valor.filter = filtroEspacial(campo, edicao.relacao, edicao.geometria);
        }
      }
      valor.edicao = { ...edicao, geometria: edicao.geometria ? { tipo: edicao.geometria.tipo, coordenadas: edicao.geometria.coordenadas.map(p => [...p]) } : undefined };
      salvar(valor);
    } catch (e) { erro = e instanceof Error ? e.message : 'Confira os filtros.'; }
  }
  onMount(() => {
    count = filtros?.count?.toString() ?? '';
    edicao = filtros?.edicao ? structuredClone($state.snapshot(filtros.edicao)) : { ...vazio(), bbox: filtros?.bbox?.join(',') ?? '', aplicar: Boolean(filtros?.bbox) };
    dialog.showModal(); void carregarEsquema();
    return () => controller?.abort();
  });
</script>

<dialog bind:this={dialog} aria-label={`Filtros de ${titulo}`} onclose={fechar} class="fixed inset-0 m-auto max-h-[94dvh] w-[min(48rem,96vw)] overflow-auto rounded-xl border border-slate-200 bg-white p-4 text-slate-800 shadow-xl backdrop:bg-black/40 sm:p-6">
  <form onsubmit={aplicar} class="space-y-4">
    <h2 class="break-words text-lg font-semibold">Filtros de {titulo}</h2>
    <p class="text-sm text-slate-600">Configure antes de adicionar ao mapa. Para alterar depois, remova e inclua a camada novamente.</p>
    <label class="block text-sm font-medium">Limite de feições (count)<input type="text" inputmode="numeric" bind:value={count} class="mt-1 block w-full rounded border p-2 sm:max-w-60" /></label>
    <p class="text-xs text-slate-600">Opcional. O limite vale para a soma dos lotes, em qualquer aba.</p>
    <div role="tablist" aria-label="Tipos de filtro" class="flex border-b border-slate-200">
      {#each abas as aba, indice}<button type="button" role="tab" id={`filtro-aba-${aba.id}`} aria-controls={`filtro-painel-${aba.id}`} aria-selected={edicao.aba === aba.id} tabindex={edicao.aba === aba.id ? 0 : -1} onclick={() => trocar(aba.id)} onkeydown={event => teclado(event, indice)} class={`min-w-0 flex-1 border-b-2 px-1 py-3 text-xs font-medium sm:text-sm ${edicao.aba === aba.id ? 'border-teal-700 text-teal-800' : 'border-transparent text-slate-600 hover:bg-slate-50'}`}>{aba.titulo}</button>{/each}
    </div>
    <label class="flex items-center gap-2 text-sm"><input type="checkbox" bind:checked={edicao.aplicar} class="accent-teal-700" />Aplicar condição da aba ativa</label>
    <p class="text-xs text-slate-600">Desmarque para consultar apenas com o limite. Os valores das outras abas são preservados.</p>
    {#if carregando}<p role="status" class="text-sm text-teal-800">Consultando atributos…</p>{/if}
    {#if erroEsquema}<div class="rounded border border-amber-200 bg-amber-50 p-3 text-sm"><p role="alert">{erroEsquema}</p><p class="mt-1">O retângulo e o limite continuam disponíveis.</p><button type="button" class="mt-2 underline" onclick={carregarEsquema}>Tentar consultar atributos novamente</button></div>{/if}
    <div id="filtro-painel-bbox" role="tabpanel" aria-labelledby="filtro-aba-bbox" hidden={edicao.aba !== 'bbox'} class="space-y-3">
      {#if edicao.aba === 'bbox'}<MapaFiltroWFS somenteRetangulo geometria={geometriaBbox} alterar={retangulo} />{/if}
      <label class="block text-sm">Retângulo (bbox)<input bind:value={edicao.bbox} oninput={() => edicao.aplicar = true} placeholder="-50,-20,-40,-10" class="mt-1 block w-full rounded border p-2" /></label>
      <p class="text-xs text-slate-600">Oeste, sul, leste, norte em graus. Você também pode ajustar as coordenadas digitando. O retângulo não atravessa o antimeridiano.</p>
    </div>
    <div id="filtro-painel-atributos" role="tabpanel" aria-labelledby="filtro-aba-atributos" hidden={edicao.aba !== 'atributos'}>
      <FiltroAtributoWFS campos={atributos} comparacoes={documento.comparacoes ?? []} bind:campo={edicao.campo} bind:operador={edicao.operador} bind:valor={edicao.valor} />
      {#if !carregando && !erroEsquema && !atributos.length}<p role="status" class="mt-2 text-sm">O esquema não anuncia atributos compatíveis.</p>{/if}
    </div>
    <div id="filtro-painel-espacial" role="tabpanel" aria-labelledby="filtro-aba-espacial" hidden={edicao.aba !== 'espacial'} class="space-y-3">
      <label class="block text-sm">Propriedade geométrica<select bind:value={edicao.propriedade} class="mt-1 block w-full rounded border p-2"><option value="">Escolha uma propriedade</option>{#each geometricos as campo}<option value={campo.referencia}>{campo.nome}</option>{/each}</select></label>
      <label class="block text-sm">Relação espacial<select bind:value={edicao.relacao} class="mt-1 block w-full rounded border p-2"><option value="">Escolha uma relação</option>{#each relacoes as op}<option value={op.id}>{op.titulo}</option>{/each}</select></label>
      {#if !relacoes.length}<p role="status" class="text-sm">O serviço não anuncia relações espaciais compatíveis.</p>{/if}
      {#if !carregando && !erroEsquema && !geometricos.length}<p role="status" class="text-sm">O esquema não anuncia propriedades geométricas compatíveis.</p>{/if}
      {#if edicao.aba === 'espacial'}<MapaFiltroWFS geometria={edicao.geometria} alterar={valor => { edicao.geometria = valor; edicao.aplicar = true; }} />{/if}
    </div>
    {#if erro}<p role="alert" class="text-sm text-red-700">{erro}</p>{/if}
    <div class="flex flex-wrap justify-end gap-2 border-t pt-3">
      <button type="button" class="rounded border p-2 text-sm" onclick={() => { count = ''; edicao = vazio(); erro = ''; }}>Limpar filtros</button>
      <button type="button" class="rounded border p-2 text-sm" onclick={fechar}>Cancelar</button>
      <button type="submit" class="rounded bg-teal-800 p-2 text-sm text-white">Salvar filtros</button>
    </div>
  </form>
</dialog>
