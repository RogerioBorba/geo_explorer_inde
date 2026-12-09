<script lang="ts">
  import { percentualFeicoes } from '#lib/components/openlayers/selectLayers/progresso';
  let { titulo, recebidas = 0, total, carregando, noMapa = false }: { titulo: string; recebidas?: number; total?: number; carregando: boolean; noMapa?: boolean } = $props();
  const percentual = $derived(percentualFeicoes(recebidas, total, carregando));
  const detalhe = $derived(percentual === undefined
    ? `${recebidas.toLocaleString('pt-BR')} feições recebidas; total indisponível`
    : `${recebidas.toLocaleString('pt-BR')} de ${total?.toLocaleString('pt-BR')} feições (${percentual}%)`);
</script>

<div class="mt-2 min-w-0 text-xs text-teal-800">
  {#if carregando || percentual !== undefined}<progress aria-label={`${noMapa ? 'Progresso no mapa' : 'Progresso'} de ${titulo}`} aria-valuetext={detalhe} max="100" value={percentual} class="block h-2 w-full accent-teal-700"></progress>{/if}
  <p class="mt-1 break-words">{detalhe}</p>
</div>
