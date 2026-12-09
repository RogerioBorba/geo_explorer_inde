<script lang="ts">
  import { onMount } from 'svelte';
  import Map from 'ol/Map';
  import View from 'ol/View';
  import TileLayer from 'ol/layer/Tile';
  import OSM from 'ol/source/OSM';
  import { fromLonLat } from 'ol/proj';
  import VectorLayer from 'ol/layer/Vector';
  import VectorSource from 'ol/source/Vector';
  import type BaseLayer from 'ol/layer/Base';
  import { layerManager, mapper_ol } from '#lib/shared/openlayers/shared.svelte';
  import { removerCamada, atualizarCarregamentoWFS, atualizarProgressoWFS } from '#lib/camadas/selecionadas';
  import ProgressoWFS from '../selectLayers/ProgressoWFS.svelte';
  import ConsultaInformacoes from './ConsultaInformacoes.svelte';
  import type { CamadaWFS } from '#lib/types/camadas';
  import { carregarFeicoesWFS, criarCamadaWMS } from './carregadores';
  import { criarEstiloVetorial } from '../estiloVetorial';
  import type { EstiloVetorial } from '#lib/camadas/estiloVetorial';
  import { camadaVolumosa } from '#lib/components/openlayers/map/renderizacao';
  import { criarCamadaVetorial, ehCamadaVetorial } from './renderizacaoVetorial';
  import 'ol/ol.css';

  let target: HTMLDivElement;
  let map = $state.raw<Map | undefined>();
  const layers = new globalThis.Map<string, { layer: BaseLayer; descartar: () => void }>();
  const estilos = new globalThis.Map<string, EstiloVetorial>();
  let falhas = $state<Record<string, string>>({});
  const avisos = new globalThis.Map<string, ReturnType<typeof setTimeout>>();
  let carregadas = $state<Record<string, string>>({});
  const carregandoWFS = $derived(layerManager.selectedLayers.filter((entry): entry is CamadaWFS => entry.type === 'WFS' && entry.wfs.carregando));
  const parciais = $derived(layerManager.selectedLayers.flatMap(entry => {
    if (entry.type !== 'WFS' || entry.wfs.carregando) return [];
    const recebida = entry.wfs.recebidas;
    const total = entry.wfs.quantidade;
    return recebida !== undefined && total !== undefined && recebida < total
      ? [`${entry.title}: o serviço retornou ${recebida} de ${total} feições; a visualização está parcial.`]
      : [];
  }));

  function limparFalha(id: string) {
    clearTimeout(avisos.get(id));
    avisos.delete(id);
    delete falhas[id];
  }

  function informarFalha(id: string, titulo: string) {
    limparFalha(id);
    falhas[id] = `Não foi possível carregar ${titulo} no mapa.`;
    avisos.set(id, setTimeout(() => { avisos.delete(id); delete falhas[id]; }, 2000));
    removerCamada(id);
  }

  function informarSucesso(id: string, titulo: string) {
    limparFalha(id);
    carregadas[id] = `Camada ${titulo} carregada.`;
  }

  function adicionarVetor(entry: CamadaWFS) {
    const source = new VectorSource();
    const layer = criarCamadaVetorial(source, criarEstiloVetorial(entry.wfs.estilo), entry.wfs.quantidade);
    const controller = new AbortController();
    estilos.set(entry.id, entry.wfs.estilo);
    const recurso = {
      layer,
      descartar() {
        controller.abort();
        recurso.layer.dispose();
        source.clear(true);
        source.dispose();
      }
    };
    layers.set(entry.id, recurso);
    map?.addLayer(layer);
    atualizarProgressoWFS(entry.id, 0);
    atualizarCarregamentoWFS(entry.id, true);
    void carregarFeicoesWFS(entry, controller.signal, features => {
      if (controller.signal.aborted) return;
      source.addFeatures(features);
      atualizarProgressoWFS(entry.id, source.getFeatures().length);
    }).then(() => {
      if (controller.signal.aborted) return;
      atualizarProgressoWFS(entry.id, source.getFeatures().length);
      atualizarCarregamentoWFS(entry.id, false);
      informarSucesso(entry.id, entry.title);
    }).catch(() => {
      if (!controller.signal.aborted) informarFalha(entry.id, entry.title);
    });
  }

  onMount(() => {
    map = new Map({ target, layers: [new TileLayer({ source: new OSM() })], view: new View({ center: fromLonLat([-52, -15]), zoom: 4 }) });
    mapper_ol.map = map;
    return () => {
      for (const timer of avisos.values()) clearTimeout(timer);
      avisos.clear();
      for (const recurso of layers.values()) recurso.descartar();
      layers.clear();
      estilos.clear();
      mapper_ol.map = null;
      map?.setTarget(undefined);
      map?.dispose();
      map = undefined;
    };
  });

  $effect(() => {
    if (!map) return;
    const ids = new Set(layerManager.selectedLayers.map(entry => entry.id));
    for (const [id, recurso] of layers) {
      if (ids.has(id)) continue;
      map.removeLayer(recurso.layer);
      recurso.descartar();
      layers.delete(id);
      estilos.delete(id);
      delete carregadas[id];
    }
    for (const [indice, entry] of layerManager.selectedLayers.entries()) {
      const recurso = layers.get(entry.id);
      if (!recurso) {
        if (entry.type === 'WFS') adicionarVetor(entry);
        else {
          const nova = criarCamadaWMS(entry, () => informarSucesso(entry.id, entry.title), () => informarFalha(entry.id, entry.title));
          layers.set(entry.id, nova);
          map.addLayer(nova.layer);
        }
      } else if (entry.type === 'WFS' && ehCamadaVetorial(recurso.layer)) {
        let layer = recurso.layer;
        if (layer instanceof VectorLayer && camadaVolumosa(entry.wfs.quantidade, entry.wfs.recebidas)) {
          const source = layer.getSource();
          if (source) {
            const anterior = layer;
            layer = criarCamadaVetorial(source, criarEstiloVetorial(entry.wfs.estilo), Math.max(entry.wfs.quantidade ?? 0, entry.wfs.recebidas ?? 0));
            layer.setZIndex(anterior.getZIndex() ?? 0);
            map.removeLayer(anterior);
            recurso.layer = layer;
            map.addLayer(layer);
            anterior.dispose();
            estilos.set(entry.id, entry.wfs.estilo);
          }
        }
        if (estilos.get(entry.id) !== entry.wfs.estilo) {
          layer.setStyle(criarEstiloVetorial(entry.wfs.estilo));
          estilos.set(entry.id, entry.wfs.estilo);
        }
      }
      layers.get(entry.id)?.layer.setZIndex(layerManager.selectedLayers.length - indice);
    }
  });
</script>

<div bind:this={target} class="h-full min-h-80 w-full" role="region" aria-label="Mapa do Brasil"></div>
<ConsultaInformacoes mapa={map} camadas={layers} />
{#if Object.keys(falhas).length}<div role="alert" class="absolute bottom-8 left-3 right-3 rounded bg-white/95 p-3 text-sm text-red-800 shadow">{Object.values(falhas).join(' ')}</div>{/if}
<p role="status" class="sr-only">{Object.values(carregadas).join(' ')}</p>
{#if carregandoWFS.length}<div class="absolute bottom-32 right-3 max-h-[30vh] max-w-[min(320px,90%)] overflow-auto rounded bg-white/95 p-3 text-sm text-teal-900 shadow"><p role="status">Carregando feições…</p>{#each carregandoWFS as entry (entry.id)}<p class="mt-2 break-words text-xs font-medium">{entry.title}</p><ProgressoWFS titulo={entry.title} recebidas={entry.wfs.recebidas} total={entry.wfs.quantidade} carregando={entry.wfs.carregando} noMapa />{/each}</div>{/if}
{#if parciais.length}<p role="status" class="absolute bottom-20 left-3 right-3 rounded bg-white/95 p-3 text-sm text-amber-900 shadow">{parciais.join(' ')}</p>{/if}
