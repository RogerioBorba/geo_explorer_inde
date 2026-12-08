import ImageLayer from 'ol/layer/Image.js';
import ImageWMS from 'ol/source/ImageWMS.js';
import GeoJSON from 'ol/format/GeoJSON.js';
import WFS from 'ol/format/WFS.js';
import type Feature from 'ol/Feature.js';
import { get } from '#lib/request/get.ts';
import { urlGetFeature } from '#lib/ogc/wfs/descoberta.ts';
import type { CamadaWFS, CamadaWMS } from '#lib/shared/openlayers/camadas';

export async function carregarFeicoesWFS(entry: CamadaWFS, signal: AbortSignal, receber: (features: Feature[]) => void): Promise<number> {
  const config = entry.wfs;
  const limite = config.filtros?.count;
  const total = Math.min(config.quantidade ?? limite ?? 0, limite ?? Infinity);
  const paginar = config.version.startsWith('2.') && total > 1000;
  let inicio = 0;
  let recebidas = 0;
  let anterior: string | undefined;
  const identificadores = new Set<string | number>();
  do {
    signal.throwIfAborted();
    const pagina = paginar ? { inicio, limite: Math.min(1000, total - recebidas) } : undefined;
    const response = await get(urlGetFeature(config, entry.name, false, pagina), { signal });
    const texto = await response.text();
    signal.throwIfAborted();
    // Um serviço que ignora STARTINDEX não pode inflar o progresso com o mesmo lote.
    const features = lerFeicoesWFS(texto, config);
    if (!features.length) break;
    const assinatura = paginar ? new GeoJSON().writeFeatures(features) : undefined;
    if (paginar && assinatura === anterior) break;
    const novas = paginar ? features.filter(feature => {
      const id = feature.getId();
      if (id === undefined) return true;
      if (identificadores.has(id)) return false;
      identificadores.add(id);
      return true;
    }) : features;
    if (!novas.length) break;
    const lote = limite === undefined ? novas : novas.slice(0, Math.max(0, limite - recebidas));
    receber(lote);
    recebidas += lote.length;
    inicio += features.length;
    anterior = assinatura;
  } while (paginar && recebidas < total);
  return recebidas;
}

function lerFeicoesWFS(texto: string, config: CamadaWFS['wfs']): Feature[] {
  const options = { dataProjection: 'EPSG:4326', featureProjection: 'EPSG:3857' };
  if (config.formato) return new GeoJSON().readFeatures(texto, options);

  const doc = new DOMParser().parseFromString(texto, 'application/xml');
  if (doc.documentElement.localName !== 'FeatureCollection' || doc.getElementsByTagNameNS('*', 'parsererror').length) {
    throw new Error('Resposta WFS inválida.');
  }
  return new WFS({ version: config.version === '2.0.2' ? '2.0.0' : config.version }).readFeatures(doc, options);
}

export function criarCamadaWMS(entry: CamadaWMS, carregou: () => void, falhou: () => void) {
  const config = entry.wms;
  const source = new ImageWMS({
    url: entry.url,
    projection: config.projection,
    params: { LAYERS: entry.name, STYLES: config.style, VERSION: config.version, FORMAT: config.format }
  });
  let controller: AbortController | undefined;
  source.setImageLoadFunction((image, url) => {
    controller?.abort();
    const pedido = new AbortController();
    controller = pedido;
    const element = image.getImage() as HTMLImageElement;
    void (async () => {
      let objectUrl: string | undefined;
      try {
        const response = await get(url, { signal: pedido.signal });
        if (!response.headers.get('content-type')?.startsWith('image/')) throw new Error('Resposta cartográfica inválida.');
        const blob = await response.blob();
        pedido.signal.throwIfAborted();
        objectUrl = URL.createObjectURL(blob);
        element.src = objectUrl;
        await element.decode();
        if (!pedido.signal.aborted) carregou();
      } catch {
        if (!pedido.signal.aborted) {
          element.dispatchEvent(new Event('error'));
          falhou();
        }
      } finally {
        if (objectUrl) URL.revokeObjectURL(objectUrl);
      }
    })();
  });
  const layer = new ImageLayer({ source });
  return {
    layer,
    descartar() {
      controller?.abort();
      layer.dispose();
      source.dispose();
    }
  };
}
