import type { ConfiguracaoWMS } from '#lib/types/camadas';
import ImageWMS from 'ol/source/ImageWMS.js';

export function urlConsultaWMS(nome: string, config: ConfiguracaoWMS, coordenada: number[], resolucao: number, projecao: string): string | undefined {
  if (!config.consulta || coordenada.length !== 2 || !coordenada.every(Number.isFinite) || !Number.isFinite(resolucao) || resolucao <= 0) return undefined;
  const url = new URL(config.consulta.endpoint);
  const parametros = new Set(['service', 'request', 'version', 'layers', 'query_layers', 'styles', 'format', 'info_format', 'crs', 'srs', 'bbox', 'width', 'height', 'i', 'j', 'x', 'y', 'feature_count']);
  for (const key of [...url.searchParams.keys()]) if (parametros.has(key.toLowerCase())) url.searchParams.delete(key);
  const source = new ImageWMS({ url: url.href, projection: config.projection, params: { LAYERS: nome, STYLES: config.style, VERSION: config.version, FORMAT: config.format } });
  try {
    return source.getFeatureInfoUrl(coordenada, resolucao, projecao, { QUERY_LAYERS: nome, INFO_FORMAT: config.consulta.formato, FEATURE_COUNT: 10 });
  } finally { source.dispose(); }
}
