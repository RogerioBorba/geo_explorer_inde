import type { CampoWFS } from './filtros.ts';

const XSD = 'http://www.w3.org/2001/XMLSchema';
const GML = ['http://www.opengis.net/gml', 'http://www.opengis.net/gml/3.2'];

/** Lê apenas declarações locais; imports remotos não são buscados implicitamente. */
export function lerEsquemaWFS(xml: string, nomeFeicao: string): CampoWFS[] {
  if (/<!DOCTYPE|<!ENTITY/i.test(xml)) throw new Error('O esquema não pode conter DTD ou entidades.');
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const schema = doc.documentElement;
  if (doc.getElementsByTagNameNS('*', 'parsererror').length || schema.localName !== 'schema' || schema.namespaceURI !== XSD) throw new Error('O serviço retornou um esquema XML inválido.');
  const namespace = schema.getAttribute('targetNamespace') ?? '';
  const globais = Array.from(schema.children);
  const declaracao = globais.find(el => el.namespaceURI === XSD && el.localName === 'element' && el.getAttribute('name') === nomeFeicao.split(':').at(-1));
  if (!declaracao) throw new Error('O esquema não descreve o tipo de feição solicitado.');
  const filhos = (el: Element, nome: string) => Array.from(el.children).filter(c => c.namespaceURI === XSD && c.localName === nome);
  function resolver(el: Element, valor: string) {
    const partes = valor.split(':');
    return { nome: partes.at(-1)!, namespace: el.lookupNamespaceURI(partes.length > 1 ? partes[0] : null) ?? '' };
  }
  function local(el: Element, tipo: string, categoria: string): Element | undefined {
    const q = resolver(el, tipo);
    return q.namespace === namespace ? globais.find(c => c.namespaceURI === XSD && c.localName === categoria && c.getAttribute('name') === q.nome) : undefined;
  }
  function tipoCampo(el: Element, nome: string, visitados = new Set<Element>()): CampoWFS['tipo'] | undefined {
    const q = resolver(el, nome);
    if (GML.includes(q.namespace) && /^(?:Geometry|Point|MultiPoint|Curve|MultiCurve|LineString|MultiLineString|Surface|MultiSurface|Polygon|MultiPolygon)PropertyType$/.test(q.nome)) return 'geometria';
    if (q.namespace === XSD) {
      if (['string', 'normalizedString', 'token', 'anyURI'].includes(q.nome)) return 'texto';
      if (['decimal', 'float', 'double'].includes(q.nome)) return 'numero';
      if (['integer', 'int', 'long', 'short', 'byte', 'nonNegativeInteger', 'positiveInteger', 'nonPositiveInteger', 'negativeInteger', 'unsignedLong', 'unsignedInt', 'unsignedShort', 'unsignedByte'].includes(q.nome)) return 'inteiro';
      if (q.nome === 'date') return 'data';
      if (q.nome === 'dateTime') return 'dataHora';
      if (q.nome === 'boolean') return 'booleano';
    }
    const simples = local(el, nome, 'simpleType');
    if (simples && !visitados.has(simples)) {
      visitados.add(simples);
      const restricao = filhos(simples, 'restriction')[0];
      if (restricao?.getAttribute('base')) return tipoCampo(restricao, restricao.getAttribute('base')!, visitados);
    }
    return undefined;
  }
  const campos: CampoWFS[] = [];
  const visitados = new Set<Element>();
  function lerComplexo(tipo: Element) {
    if (visitados.has(tipo)) throw new Error('O esquema contém referência circular.');
    visitados.add(tipo);
    const conteudo = filhos(tipo, 'complexContent')[0];
    const extensao = conteudo && filhos(conteudo, 'extension')[0];
    if (extensao?.getAttribute('base')) {
      const base = local(extensao, extensao.getAttribute('base')!, 'complexType');
      if (base) lerComplexo(base);
      else if (!GML.includes(resolver(extensao, extensao.getAttribute('base')!).namespace)) throw new Error('O esquema depende de um tipo externo incompatível.');
    }
    const sequencia = filhos(extensao ?? tipo, 'sequence')[0] ?? filhos(extensao ?? tipo, 'all')[0];
    if (!sequencia) return;
    for (const propriedade of filhos(sequencia, 'element')) {
      if (propriedade.getAttribute('maxOccurs') && propriedade.getAttribute('maxOccurs') !== '1') continue;
      const ref = propriedade.getAttribute('ref');
      const elemento = ref ? local(propriedade, ref, 'element') : propriedade;
      if (!elemento) continue;
      const nome = elemento.getAttribute('name');
      const tipoNome = elemento.getAttribute('type');
      const restricao = filhos(elemento, 'simpleType')[0]?.getElementsByTagNameNS(XSD, 'restriction')[0];
      const tipo = tipoNome ? tipoCampo(elemento, tipoNome) : restricao?.getAttribute('base') ? tipoCampo(restricao, restricao.getAttribute('base')!) : undefined;
      if (!nome || !tipo) continue;
      const qualificado = Boolean(ref) || (elemento.getAttribute('form') ?? schema.getAttribute('elementFormDefault')) === 'qualified';
      campos.push({ nome, tipo, referencia: qualificado && namespace ? `d:${nome}` : nome, namespace: qualificado ? namespace : undefined });
    }
  }
  const nomeTipo = declaracao.getAttribute('type');
  const complexo = nomeTipo ? local(declaracao, nomeTipo, 'complexType') : filhos(declaracao, 'complexType')[0];
  if (!complexo) throw new Error('O esquema da feição não possui um tipo complexo local compatível.');
  lerComplexo(complexo);
  if (!campos.length) throw new Error('O esquema não anuncia propriedades compatíveis com os filtros.');
  return campos;
}
