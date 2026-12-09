import type { IWMSRequestType } from './wms/wmsCapabilities';

export interface ConsultaWMS { endpoint: string; formato: string; }
export interface AtributoFeicao { nome: string; valor: string; }

const formatos = ['application/json', 'application/geo+json', 'application/vnd.geo+json', 'application/vnd.ogc.gml', 'text/xml', 'application/xml', 'text/html', 'text/plain'];

export function selecionarConsultaWMS(queryable: boolean | undefined, operacoes: IWMSRequestType[]): ConsultaWMS | undefined {
  if (!queryable) return undefined;
  const operacao = operacoes.find(item => item.name === 'GetFeatureInfo');
  const endpoint = operacao?.getURLs[0];
  const formato = formatos.flatMap(mime => operacao?.formats.filter(value => value.split(';', 1)[0].trim().toLowerCase() === mime) ?? [])[0];
  return endpoint && formato ? { endpoint, formato } : undefined;
}

export function atributosFeicao(properties: Record<string, unknown>, geometria = 'geometry', id?: string | number): AtributoFeicao[] {
  const atributos = Object.entries(properties).filter(([nome]) => nome !== geometria).map(([nome, valor]) => ({ nome, valor: valor == null ? '—' : typeof valor === 'object' ? JSON.stringify(valor) : String(valor) }));
  return id === undefined ? atributos : [{ nome: 'Identificador', valor: String(id) }, ...atributos];
}

function registro(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function lerInformacoesJSON(texto: string): AtributoFeicao[][] {
  const value: unknown = JSON.parse(texto);
  if (!registro(value) || value.exceptions || value.error) throw new Error('Resposta de consulta inválida.');
  const features: unknown[] = value.type === 'FeatureCollection' && Array.isArray(value.features) ? value.features : [value];
  if (value.type === 'FeatureCollection' && !Array.isArray(value.features)) throw new Error('Coleção inválida.');
  return features.map(feature => {
    if (!registro(feature)) throw new Error('Feição inválida.');
    const properties = feature.type === 'Feature' || 'properties' in feature ? feature.properties : feature;
    if (properties !== null && !registro(properties)) throw new Error('Atributos inválidos.');
    return atributosFeicao(properties ?? {}, 'geometry', typeof feature.id === 'string' || typeof feature.id === 'number' ? feature.id : undefined);
  });
}

/** Interpreta respostas como dados; nenhum conteúdo externo é inserido como HTML. Requer DOM no navegador. */
export function lerInformacoes(texto: string, formato: string): AtributoFeicao[][] {
  if (!texto.trim()) return [];
  const mime = formato.split(';', 1)[0].trim().toLowerCase();
  if (mime.includes('json')) return lerInformacoesJSON(texto);
  // Alguns serviços enviam exceções XML mesmo quando o formato pedido é texto ou HTML.
  if (/<(?:\w+:)?(?:ServiceException|ExceptionReport)\b/i.test(texto)) throw new Error('O serviço recusou a consulta.');
  if (mime === 'text/html') {
    const doc = new DOMParser().parseFromString(texto, 'text/html');
    for (const node of doc.querySelectorAll('script, style, iframe, object, embed, img, link')) node.remove();
    const tabelas = Array.from(doc.querySelectorAll('table')).flatMap(table => {
      const linhas = Array.from(table.querySelectorAll('tr')).map(row => Array.from(row.children).filter(cell => ['TH', 'TD'].includes(cell.tagName)));
      const cabecalho = linhas[0];
      if (cabecalho?.length && cabecalho.every(cell => cell.tagName === 'TH')) {
        return linhas.slice(1).filter(cells => cells.some(cell => cell.tagName === 'TD')).map(cells => cabecalho.map((cell, index) => ({ nome: cell.textContent?.trim() || `Atributo ${index + 1}`, valor: cells[index]?.textContent?.trim() || '—' })));
      }
      const atributos = linhas.flatMap(cells => cells.length >= 2 ? [{ nome: cells[0].textContent?.trim() || 'Atributo', valor: cells.slice(1).map(cell => cell.textContent?.trim() ?? '').join(' | ') }] : []);
      return atributos.length ? [atributos] : [];
    });
    const textoSeguro = doc.body.textContent?.trim();
    return tabelas.length ? tabelas : textoSeguro ? [[{ nome: 'Informação', valor: textoSeguro }]] : [];
  }
  if (mime === 'text/plain') return [[{ nome: 'Informação', valor: texto.trim() }]];
  if (/<!DOCTYPE/i.test(texto)) throw new Error('Resposta de consulta incompatível.');
  const doc = new DOMParser().parseFromString(texto, 'application/xml');
  if (doc.getElementsByTagNameNS('*', 'parsererror').length) throw new Error('XML de consulta inválido.');
  const all = Array.from(doc.getElementsByTagName('*'));
  if (all.some(el => ['ServiceException', 'ExceptionReport', 'Exception'].includes(el.localName))) throw new Error('O serviço recusou a consulta.');
  const members = all.filter(el => ['featureMember', 'member', 'featureMembers'].includes(el.localName)).flatMap(el => Array.from(el.children));
  const fields = all.filter(el => el.localName === 'FIELDS');
  const features = members.length ? members : fields.length ? fields : doc.documentElement.localName === 'FeatureCollection' ? [] : [doc.documentElement];
  return features.map(feature => {
    const atributos: AtributoFeicao[] = Array.from(feature.attributes).filter(attr => !attr.name.startsWith('xmlns')).map(attr => ({ nome: attr.localName, valor: attr.value }));
    const folhas = (el: Element, prefixo = '') => {
      for (const child of Array.from(el.children)) {
        if (child.namespaceURI?.includes('opengis.net/gml') || Array.from(child.getElementsByTagName('*')).some(node => node.namespaceURI?.includes('opengis.net/gml'))) continue;
        const nome = prefixo ? `${prefixo}.${child.localName}` : child.localName;
        if (child.children.length) folhas(child, nome);
        else atributos.push({ nome, valor: child.textContent?.trim() || '—' });
      }
    };
    folhas(feature);
    return atributos;
  });
}
