import VectorLayer from 'ol/layer/Vector.js';
import VectorImageLayer from 'ol/layer/VectorImage.js';
import type VectorSource from 'ol/source/Vector.js';
import type Style from 'ol/style/Style.js';
import { camadaVolumosa } from '#lib/components/openlayers/map/renderizacao.ts';

export type CamadaVetorial = VectorLayer<VectorSource> | VectorImageLayer<VectorSource>;

export function ehCamadaVetorial(layer: unknown): layer is CamadaVetorial {
  return layer instanceof VectorLayer || layer instanceof VectorImageLayer;
}

export function criarCamadaVetorial(source: VectorSource, style: Style, quantidade?: number): CamadaVetorial {
  return camadaVolumosa(quantidade, source.getFeatures().length)
    ? new VectorImageLayer({ source, style, imageRatio: 1 })
    : new VectorLayer({ source, style });
}
