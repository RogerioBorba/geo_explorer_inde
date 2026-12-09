import Style from 'ol/style/Style';
import Stroke from 'ol/style/Stroke';
import Fill from 'ol/style/Fill';
import CircleStyle from 'ol/style/Circle';
import type { EstiloVetorial } from '#lib/camadas/estiloVetorial';

export function criarEstiloVetorial(estilo: EstiloVetorial): Style {
  const stroke = new Stroke({
    color: estilo.corLinha, width: 2,
    lineDash: estilo.tipoLinha === 'tracejada' ? [8, 6] : estilo.tipoLinha === 'pontilhada' ? [2, 6] : undefined
  });
  const fill = estilo.preencher ? new Fill({ color: `${estilo.corPreenchimento}40` }) : undefined;
  return new Style({ stroke, fill, image: new CircleStyle({ radius: 5, stroke, fill }) });
}
