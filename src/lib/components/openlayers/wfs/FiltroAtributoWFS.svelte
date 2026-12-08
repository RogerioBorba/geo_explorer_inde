<script lang="ts">
  import { operadoresDoCampo, type CampoWFS } from '#lib/ogc/wfs/filtros';
  let { campos, comparacoes, campo = $bindable(''), operador = $bindable(''), valor = $bindable('') }: {
    campos: CampoWFS[]; comparacoes: string[]; campo?: string; operador?: string; valor?: string;
  } = $props();
  const selecionado = $derived(campos.find(c => c.referencia === campo));
  const operadores = $derived(selecionado ? operadoresDoCampo(selecionado).filter(op => comparacoes.includes(op.id)) : []);
  function selecionar(event: Event) {
    campo = (event.currentTarget as HTMLSelectElement).value;
    const atributo = campos.find(c => c.referencia === campo);
    operador = atributo ? operadoresDoCampo(atributo).find(op => comparacoes.includes(op.id))?.id ?? '' : '';
    valor = '';
  }
</script>

<div class="space-y-3">
  <label class="block text-sm">Campo<select bind:value={campo} onchange={selecionar} class="mt-1 block w-full rounded border p-2"><option value="">Escolha um campo</option>{#each campos as item}<option value={item.referencia}>{item.nome}</option>{/each}</select></label>
  <label class="block text-sm">Operador<select bind:value={operador} class="mt-1 block w-full rounded border p-2" disabled={!operadores.length}><option value="">Escolha um operador</option>{#each operadores as op}<option value={op.id}>{op.titulo}</option>{/each}</select></label>
  {#if selecionado?.tipo === 'booleano'}
    <label class="block text-sm">Valor<select bind:value={valor} class="mt-1 block w-full rounded border p-2"><option value="">Escolha um valor</option><option value="true">Verdadeiro</option><option value="false">Falso</option></select></label>
  {:else}
    <label class="block text-sm">Valor<input type={selecionado?.tipo === 'data' ? 'date' : selecionado?.tipo === 'dataHora' ? 'datetime-local' : 'text'} bind:value={valor} class="mt-1 block w-full rounded border p-2" disabled={!selecionado} /></label>
  {/if}
  {#if selecionado?.tipo === 'numero' || selecionado?.tipo === 'inteiro'}<p class="text-xs text-slate-600">Informe {selecionado.tipo === 'inteiro' ? 'um número inteiro' : 'um número com ponto decimal'}, sem separador de milhares.</p>{/if}
  {#if selecionado && !operadores.length}<p role="status" class="text-sm text-amber-800">O serviço não anuncia operadores compatíveis com esse campo.</p>{/if}
</div>
