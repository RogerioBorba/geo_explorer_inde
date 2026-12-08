<script lang="ts">
  import { onMount } from 'svelte';
  import Map from 'ol/Map.js';
  import View from 'ol/View.js';
  import TileLayer from 'ol/layer/Tile.js';
  import VectorLayer from 'ol/layer/Vector.js';
  import OSM from 'ol/source/OSM.js';
  import VectorSource from 'ol/source/Vector.js';
  import Draw, { createBox } from 'ol/interaction/Draw.js';
  import Feature from 'ol/Feature.js';
  import Point from 'ol/geom/Point.js';
  import Polygon from 'ol/geom/Polygon.js';
  import { fromLonLat } from 'ol/proj.js';
  import 'ol/ol.css';
  import type { GeometriaFiltro } from '#lib/ogc/wfs/filtros';

  let { geometria, somenteRetangulo = false, alterar }: { geometria?: GeometriaFiltro; somenteRetangulo?: boolean; alterar: (valor?: GeometriaFiltro) => void } = $props();
  let alvo: HTMLDivElement;
  let mapa = $state.raw<Map>();
  let desenho: Draw | undefined;
  let instrucao = $state('Use os botões para iniciar um desenho.');
  const fonte = new VectorSource();
  function interromper() {
    if (desenho && mapa) { mapa.removeInteraction(desenho); desenho.dispose(); desenho = undefined; }
  }
  function iniciar(tipo: 'retangulo' | 'Polygon' | 'Point') {
    if (!mapa) return;
    interromper();
    desenho = new Draw({ type: tipo === 'retangulo' ? 'Circle' : tipo, ...(tipo === 'retangulo' ? { geometryFunction: createBox() } : {}) });
    instrucao = tipo === 'retangulo' ? 'Clique ou toque em dois cantos opostos do retângulo.' : tipo === 'Point' ? 'Clique ou toque na posição do ponto.' : 'Marque os vértices e toque no primeiro ponto ou dê dois cliques para concluir.';
    desenho.on('drawend', event => {
      const original = event.feature.getGeometry();
      if (!(original instanceof Point || original instanceof Polygon)) return;
      const transformada = original.clone().transform('EPSG:3857', 'EPSG:4326');
      const pontos = transformada instanceof Point ? [transformada.getCoordinates()] : (transformada as Polygon).getCoordinates()[0];
      alterar({ tipo: transformada instanceof Point ? 'Point' : 'Polygon', coordenadas: pontos.map(p => [Number(p[0].toFixed(6)), Number(p[1].toFixed(6))]) });
      desenho?.setActive(false);
      instrucao = 'Geometria desenhada. Você pode desenhar novamente ou limpar.';
    });
    mapa.addInteraction(desenho);
  }
  $effect(() => {
    const valor = geometria;
    if (!mapa) return;
    fonte.clear();
    if (valor) {
      const geom = valor.tipo === 'Point' ? new Point(valor.coordenadas[0]) : new Polygon([valor.coordenadas]);
      fonte.addFeature(new Feature(geom.transform('EPSG:4326', 'EPSG:3857')));
    }
  });
  onMount(() => {
    const camadaBase = new TileLayer({ source: new OSM() });
    const camadaDesenho = new VectorLayer({ source: fonte });
    const instancia = new Map({ target: alvo, layers: [camadaBase, camadaDesenho], view: new View({ center: fromLonLat([-54, -15]), zoom: 3.5 }) });
    mapa = instancia;
    if (geometria) {
      const geom = geometria.tipo === 'Point' ? new Point(geometria.coordenadas[0]) : new Polygon([geometria.coordenadas]);
      instancia.getView().fit(geom.transform('EPSG:4326', 'EPSG:3857'), { padding: [35, 35, 35, 35], maxZoom: 8 });
    }
    const observador = new ResizeObserver(() => instancia.updateSize());
    observador.observe(alvo);
    return () => {
      interromper(); observador.disconnect(); instancia.setTarget(undefined); instancia.dispose();
      camadaDesenho.dispose(); fonte.dispose(); camadaBase.getSource()?.dispose(); camadaBase.dispose();
    };
  });
</script>

<div class="space-y-2">
  <div class="flex flex-wrap gap-2">
    <button type="button" class="rounded border px-3 py-2 text-xs hover:bg-teal-50" onclick={() => iniciar('retangulo')}>Desenhar retângulo</button>
    {#if !somenteRetangulo}
      <button type="button" class="rounded border px-3 py-2 text-xs hover:bg-teal-50" onclick={() => iniciar('Polygon')}>Desenhar polígono</button>
      <button type="button" class="rounded border px-3 py-2 text-xs hover:bg-teal-50" onclick={() => iniciar('Point')}>Desenhar ponto</button>
    {/if}
    <button type="button" class="rounded border px-3 py-2 text-xs hover:bg-slate-50" onclick={() => { interromper(); alterar(undefined); instrucao = 'Desenho limpo.'; }}>Limpar desenho</button>
    <button type="button" class="rounded border px-3 py-2 text-xs hover:bg-slate-50" onclick={() => { interromper(); instrucao = 'Use as setas para mover o mapa, + ou − para aproximar ou afastar e Tab para sair.'; alvo.focus(); }}>Navegar no mapa</button>
  </div>
  <p role="status" class="text-xs text-slate-600">{instrucao}</p>
  <div role="region" aria-label="Mapa do filtro"><div bind:this={alvo} role="application" aria-label="Mapa interativo para desenhar a geometria" tabindex="-1" class="h-64 w-full overflow-hidden rounded-lg border bg-slate-100 sm:h-72"></div></div>
  <p class="text-xs text-slate-500">Coordenadas em longitude/latitude (CRS:84). O fundo cartográfico depende de conexão; o desenho continua disponível sem ele.</p>
</div>
