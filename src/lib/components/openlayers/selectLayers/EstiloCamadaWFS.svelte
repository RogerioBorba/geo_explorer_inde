<script lang="ts">
  import type { EstiloVetorial, TipoLinha } from '#lib/camadas/estiloVetorial';
  let { titulo, estilo, alterar }: { titulo: string; estilo: EstiloVetorial; alterar: (estilo: EstiloVetorial) => void } = $props();
</script>

<fieldset class="mt-3 grid grid-cols-2 gap-3 rounded border border-slate-200 p-3 text-xs">
  <legend class="px-1 font-medium text-slate-700">Estilo de {titulo}</legend>
  <label class="flex flex-col gap-1">Cor da linha
    <input type="color" class="h-8 w-full cursor-pointer rounded border border-slate-300" value={estilo.corLinha} oninput={(event) => alterar({ ...estilo, corLinha: event.currentTarget.value })} />
  </label>
  <label class="flex flex-col gap-1">Tipo de linha
    <select aria-label="Tipo de linha" class="h-8 w-full rounded border border-slate-300 bg-white px-1" value={estilo.tipoLinha} onchange={(event) => alterar({ ...estilo, tipoLinha: event.currentTarget.value as TipoLinha })}>
      <option value="continua">Contínua</option><option value="tracejada">Tracejada</option><option value="pontilhada">Pontilhada</option>
    </select>
  </label>
  <label class="flex flex-col gap-1">Cor do preenchimento
    <input type="color" class="h-8 w-full cursor-pointer rounded border border-slate-300 disabled:opacity-40" disabled={!estilo.preencher} value={estilo.corPreenchimento} oninput={(event) => alterar({ ...estilo, corPreenchimento: event.currentTarget.value })} />
  </label>
  <label class="flex items-center gap-2"><input type="checkbox" checked={estilo.preencher} onchange={(event) => alterar({ ...estilo, preencher: event.currentTarget.checked })} />Preencher geometria</label>
  <p class="col-span-2 text-slate-500">Alterações aplicadas ao mapa. Em pontos, a linha altera o contorno do símbolo.</p>
</fieldset>
