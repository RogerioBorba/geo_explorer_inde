import { layerManager } from '#lib/shared/openlayers/shared.svelte';
import { reordenarCamadas } from './ordenacao';
import type { CamadaWMS, CamadaWFS } from '#lib/types/camadas';
import type { DocumentoWFS, FeicaoWFS } from '#lib/ogc/wfs/descoberta';
import type { CamadaDescoberta } from '#lib/ogc/wms/descoberta';
import type { IWMSCapabilities } from '#lib/ogc/wms/wmsCapabilities';
import type { CatalogoWMS } from '#lib/inde/catalogos';
import { ESTILO_VETORIAL_PADRAO, type EstiloVetorial } from '#lib/camadas/estiloVetorial';
import { mesmosFiltrosWFS, type FiltrosWFS } from '#lib/ogc/wfs/filtros';
import { selecionarConsultaWMS } from '#lib/ogc/informacoes';

export function adicionarWMS(camada: CamadaDescoberta, documento: IWMSCapabilities, catalogo: CatalogoWMS) {
  const id = `${catalogo.capabilitiesUrl}#${encodeURIComponent(camada.nome)}`;
  if (layerManager.selectedLayers.some(entry => entry.id === id)) return;
  const operation = documento.capability.requests.find(item => item.name === 'GetMap');
  const endpoint = operation?.getURLs[0];
  const projection = ['EPSG:3857', 'EPSG:4326', 'CRS:84'].find(crs => camada.modelo.crs.includes(crs));
  const format = ['image/png', 'image/jpeg'].find(item => operation?.formats.includes(item));
  if (!endpoint || !projection || !format) throw new Error('Esta camada não anuncia formato ou projeção compatível para visualização.');
  const entry: CamadaWMS = {
    id, type: 'WMS', name: camada.nome, title: camada.titulo, url: endpoint,
    metadata: camada.modelo.metadataURLs[0], styles: camada.modelo.styles,
    wms: { version: documento.version, projection, format, style: '', serviceId: catalogo.capabilitiesUrl, origem: catalogo.titulo, consulta: selecionarConsultaWMS(camada.modelo.queryable, documento.capability.requests) }
  };
  const legend = documento.capability.requests.find(item => item.name === 'GetLegendGraphic');
  if (legend?.getURLs[0] && legend.formats.includes('image/png')) {
    const url = new URL(legend.getURLs[0]);
    url.searchParams.set('SERVICE', 'WMS'); url.searchParams.set('REQUEST', 'GetLegendGraphic');
    url.searchParams.set('FORMAT', 'image/png'); url.searchParams.set('LAYER', entry.name);
    url.searchParams.delete('STYLE');
    url.searchParams.set('VERSION', documento.version);
    entry.wms.legenda = url.href;
  }
  layerManager.selectedLayers.push(entry);
}

export function removerCamada(id: string) {
  layerManager.selectedLayers = layerManager.selectedLayers.filter(entry => entry.id !== id);
}

export function moverCamada(id: string, direcao: -1 | 1) {
  layerManager.selectedLayers = reordenarCamadas(layerManager.selectedLayers, id, direcao);
}

export function adicionarWFS(feicao: FeicaoWFS, documento: DocumentoWFS, catalogo: CatalogoWMS) {
  const id = `WFS:${catalogo.capabilitiesUrl}#${encodeURIComponent(feicao.nome)}`;
  if (layerManager.selectedLayers.some(entry => entry.id === id)) return;
  const entry: CamadaWFS = {
    id, type: 'WFS', name: feicao.nome, title: feicao.titulo, url: documento.endpoint,
    wfs: { filtros: documento.filtros, version: documento.version, endpoint: documento.endpoint, formato: documento.formato, origem: catalogo.titulo, serviceId: catalogo.capabilitiesUrl, quantidade: feicao.quantidade, contando: feicao.contando, carregando: true, recebidas: 0, estilo: { ...ESTILO_VETORIAL_PADRAO } }
  };
  layerManager.selectedLayers.push(entry);
}

export function atualizarQuantidadeWFS(serviceId: string, nome: string, quantidade?: number, filtros?: FiltrosWFS) {
  layerManager.selectedLayers = layerManager.selectedLayers.map(entry => {
    if (entry.type !== 'WFS' || entry.wfs.serviceId !== serviceId || entry.name !== nome || !mesmosFiltrosWFS(entry.wfs.filtros, filtros)) return entry;
    const total = quantidade === undefined ? undefined : Math.min(quantidade, entry.wfs.filtros?.count ?? Infinity);
    return { ...entry, wfs: { ...entry.wfs, quantidade: total, contando: false } };
  });
}

export function atualizarCarregamentoWFS(id: string, carregando: boolean) {
  const camada = layerManager.selectedLayers.find(entry => entry.id === id);
  if (camada?.type !== 'WFS' || camada.wfs.carregando === carregando) return;
  layerManager.selectedLayers = layerManager.selectedLayers.map(entry => {
    if (entry.type !== 'WFS' || entry.id !== id) return entry;
    return { ...entry, wfs: { ...entry.wfs, carregando, recebidas: carregando ? 0 : entry.wfs.recebidas } };
  });
}

export function atualizarProgressoWFS(id: string, recebidas: number) {
  const camada = layerManager.selectedLayers.find(entry => entry.id === id);
  if (camada?.type !== 'WFS' || camada.wfs.recebidas === recebidas) return;
  layerManager.selectedLayers = layerManager.selectedLayers.map(entry => entry.type === 'WFS' && entry.id === id
    ? { ...entry, wfs: { ...entry.wfs, recebidas } }
    : entry);
}

export function estilizarWFS(id: string, estilo: EstiloVetorial) {
  layerManager.selectedLayers = layerManager.selectedLayers.map(entry => {
    if (entry.type !== 'WFS' || entry.id !== id) return entry;
    return { ...entry, wfs: { ...entry.wfs, estilo: { ...estilo } } };
  });
}
