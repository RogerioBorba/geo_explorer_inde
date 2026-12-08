import type { FiltrosWFS } from './filtros.ts';
import { urlPublica } from '../wms/descoberta.ts';

export interface FeicaoWFS { nome: string; titulo: string; quantidade?: number; contando?: boolean; metadado?: string; }
export interface DocumentoWFS {
  version: string; endpoint: string; formato?: string; filtros?: FiltrosWFS; feicoes: FeicaoWFS[];
  describeEndpoint?: string;
  comparacoes?: string[];
  relacoes?: string[];
}

function elementos(parent: Document | Element, nome: string): Element[] {
  return Array.from(parent.getElementsByTagNameNS('*', nome));
}
function xmlValido(texto: string): Document {
  const doc = new DOMParser().parseFromString(texto, 'application/xml');
  if (elementos(doc, 'parsererror').length) throw new Error('XML WFS inválido.');
  return doc;
}
export function lerWFS(texto: string, origem: string): DocumentoWFS {
  const doc = xmlValido(texto);
  const version = doc.documentElement.getAttribute('version') ?? '';
  if (doc.documentElement.localName !== 'WFS_Capabilities' || !['1.0.0', '1.1.0', '2.0.0', '2.0.2'].includes(version)) throw new Error('O serviço não retornou um documento WFS válido ou versão suportada.');
  const operation = elementos(doc, 'Operation').find(el => el.getAttribute('name') === 'GetFeature') ?? elementos(doc, 'GetFeature')[0];
  const http = operation && elementos(operation, 'Get')[0];
  const recurso = http && (elementos(http, 'OnlineResource')[0] ?? http);
  const href = recurso?.getAttributeNS('http://www.w3.org/1999/xlink', 'href') ?? recurso?.getAttribute('onlineResource');
  const endpoint = href ? urlPublica(new URL(href, origem).href) : undefined;
  if (!operation || !endpoint) throw new Error('O serviço não anuncia GetFeature por HTTP GET.');
  const parameter = elementos(operation, 'Parameter').find(el => el.getAttribute('name')?.toLowerCase() === 'outputformat');
  const formatos = parameter ? elementos(parameter, 'Value').map(el => el.textContent?.trim() ?? '') : [];
  for (const el of elementos(operation, 'ResultFormat')) formatos.push(...Array.from(el.children).map(child => child.localName));
  const formato = formatos.find(value => /^(application\/(geo\+)?json|json)$/i.test(value));
  const feicoes = elementos(doc, 'FeatureType').flatMap(el => {
    const campo = (nome: string) => Array.from(el.children).find(child => child.localName === nome)?.textContent?.trim();
    const nome = campo('Name');
    const metadado = elementos(el, 'MetadataURL').map(metadata => {
      const recurso = elementos(metadata, 'OnlineResource')[0] ?? metadata;
      const endereco = recurso.getAttributeNS('http://www.w3.org/1999/xlink', 'href') ?? recurso.textContent?.trim();
      return endereco ? urlPublica(endereco, origem) : undefined;
    }).find(endereco => endereco !== undefined);
    return nome ? [{ nome, titulo: campo('Title') || nome, metadado }] : [];
  });
  const describe = elementos(doc, 'Operation').find(el => el.getAttribute('name') === 'DescribeFeatureType');
  const describeHref = describe && elementos(describe, 'Get')[0]?.getAttributeNS('http://www.w3.org/1999/xlink', 'href');
  const describeEndpoint = describeHref ? urlPublica(describeHref, origem) : undefined;
  const capacidades = elementos(doc, 'Filter_Capabilities')[0];
  const comparacoes = capacidades ? elementos(capacidades, 'ComparisonOperator').map(el => el.getAttribute('name') ?? '').filter(Boolean) : [];
  const relacoes = capacidades ? elementos(capacidades, 'SpatialOperator').map(el => el.getAttribute('name') ?? '').filter(Boolean) : [];
  return { version, endpoint, formato, feicoes, describeEndpoint, comparacoes, relacoes };
}
export function urlDescribeFeatureType(documento: Pick<DocumentoWFS, 'version' | 'endpoint' | 'describeEndpoint'>, nome: string): string {
  if (!documento.describeEndpoint) throw new Error('O serviço não anuncia DescribeFeatureType por HTTP GET.');
  const url = new URL(urlGetFeature({ version: documento.version, endpoint: documento.describeEndpoint }, nome));
  url.searchParams.set('REQUEST', 'DescribeFeatureType');
  url.searchParams.delete('SRSNAME');
  return url.href;
}
export function urlGetFeature(documento: Pick<DocumentoWFS, 'version' | 'endpoint' | 'formato' | 'filtros'>, nome: string, hits = false, pagina?: { inicio: number; limite: number }): string {
  const url = new URL(documento.endpoint);
  const reservados = ['service', 'request', 'version', 'typename', 'typenames', 'resulttype', 'outputformat', 'srsname', 'count', 'maxfeatures', 'startindex', 'bbox', 'filter', 'resourceid', 'featureid', 'cql_filter'];
  for (const key of [...url.searchParams.keys()]) if (reservados.includes(key.toLowerCase())) url.searchParams.delete(key);
  url.searchParams.set('SERVICE', 'WFS'); url.searchParams.set('REQUEST', 'GetFeature');
  url.searchParams.set('VERSION', documento.version);
  url.searchParams.set(documento.version.startsWith('2.') ? 'TYPENAMES' : 'TYPENAME', nome);
  const filtros = documento.version.startsWith('2.') ? documento.filtros : undefined;
  if (filtros?.bbox) url.searchParams.set('BBOX', [...filtros.bbox, 'urn:ogc:def:crs:OGC::CRS84'].join(','));
  if (filtros?.filter) url.searchParams.set('FILTER', filtros.filter);
  if (hits) url.searchParams.set('RESULTTYPE', 'hits');
  else {
    url.searchParams.set('SRSNAME', 'EPSG:4326');
    if (documento.formato) url.searchParams.set('OUTPUTFORMAT', documento.formato);
    if (filtros?.count !== undefined) url.searchParams.set('COUNT', String(filtros.count));
    if (pagina && documento.version.startsWith('2.')) {
      url.searchParams.set('COUNT', String(Math.min(pagina.limite, filtros?.count === undefined ? pagina.limite : Math.max(0, filtros.count - pagina.inicio))));
      url.searchParams.set('STARTINDEX', String(pagina.inicio));
    }
  }
  return url.href;
}
export function quantidadeWFS(texto: string): number | undefined {
  const root = xmlValido(texto).documentElement;
  if (root.localName !== 'FeatureCollection') throw new Error('Resposta de contagem WFS inválida.');
  const value = root.getAttribute('numberMatched') ?? root.getAttribute('numberOfFeatures');
  if (!value || !/^\d+$/.test(value)) return undefined;
  const quantidade = Number(value);
  return Number.isSafeInteger(quantidade) ? quantidade : undefined;
}
export function tituloFeicao(feicao: FeicaoWFS): string {
  return `${feicao.titulo} (${feicao.contando ? 'contando feições…' : feicao.quantidade === undefined ? 'quantidade indisponível' : `${feicao.quantidade.toLocaleString('pt-BR')} feições`})`;
}
