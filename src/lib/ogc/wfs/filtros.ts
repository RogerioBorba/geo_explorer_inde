export interface FiltrosWFS {
  count?: number;
  bbox?: [number, number, number, number];
  filter?: string;
  edicao?: EdicaoFiltroWFS;
}

/** O rascunho visual não altera os critérios efetivamente enviados ao serviço. */
export function mesmosFiltrosWFS(a?: FiltrosWFS, b?: FiltrosWFS): boolean {
  return a?.count === b?.count && a?.filter === b?.filter && (a?.bbox?.join(',') ?? '') === (b?.bbox?.join(',') ?? '');
}

export interface CampoWFS {
  nome: string;
  referencia: string;
  namespace?: string;
  tipo: 'texto' | 'numero' | 'inteiro' | 'data' | 'dataHora' | 'booleano' | 'geometria';
}
export interface GeometriaFiltro {
  tipo: 'Point' | 'Polygon';
  coordenadas: [number, number][];
}
export interface EdicaoFiltroWFS {
  aba: 'bbox' | 'atributos' | 'espacial';
  aplicar: boolean;
  bbox: string;
  campo: string;
  operador: string;
  valor: string;
  propriedade: string;
  relacao: string;
  geometria?: GeometriaFiltro;
}

export const OPERADORES_ATRIBUTO = [
  { id: 'PropertyIsEqualTo', titulo: 'Igual a' },
  { id: 'PropertyIsNotEqualTo', titulo: 'Diferente de' },
  { id: 'PropertyIsLessThan', titulo: 'Menor que' },
  { id: 'PropertyIsLessThanOrEqualTo', titulo: 'Menor ou igual a' },
  { id: 'PropertyIsGreaterThan', titulo: 'Maior que' },
  { id: 'PropertyIsGreaterThanOrEqualTo', titulo: 'Maior ou igual a' },
  { id: 'PropertyIsLike', titulo: 'Contém' }
] as const;
export const RELACOES_ESPACIAIS = [
  { id: 'Intersects', titulo: 'Intersecciona' },
  { id: 'Within', titulo: 'Está dentro de' },
  { id: 'Contains', titulo: 'Contém' },
  { id: 'Disjoint', titulo: 'É separado de' },
  { id: 'Touches', titulo: 'Toca' },
  { id: 'Overlaps', titulo: 'Sobrepõe' },
  { id: 'Crosses', titulo: 'Cruza' },
  { id: 'Equals', titulo: 'É igual a' }
] as const;

function escaparXML(valor: string): string {
  return valor.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}
function envolver(campo: CampoWFS, condicao: string): string {
  const prefixo = campo.referencia.includes(':') ? campo.referencia.split(':')[0] : undefined;
  if (!/^[\p{L}_][\p{L}\p{N}_.-]*(?::[\p{L}_][\p{L}\p{N}_.-]*)?$/u.test(campo.referencia) || (prefixo && (!campo.namespace || ['fes', 'gml', 'xmlns', 'xml'].includes(prefixo)))) throw new Error('Propriedade do esquema incompatível.');
  const namespace = prefixo ? ` xmlns:${prefixo}="${escaparXML(campo.namespace!)}"` : '';
  return `<fes:Filter xmlns:fes="http://www.opengis.net/fes/2.0"${namespace}>${condicao}</fes:Filter>`;
}
export function operadoresDoCampo(campo: CampoWFS) {
  return OPERADORES_ATRIBUTO.filter(op => campo.tipo !== 'geometria' && (op.id === 'PropertyIsLike' ? campo.tipo === 'texto' : campo.tipo !== 'booleano' || ['PropertyIsEqualTo', 'PropertyIsNotEqualTo'].includes(op.id)));
}
export function filtroAtributo(campo: CampoWFS, operador: string, valor: string): string {
  if (!operadoresDoCampo(campo).some(op => op.id === operador)) throw new Error('Escolha um operador compatível com o campo.');
  const literal = campo.tipo === 'texto' ? valor : valor.trim();
  if (!literal) throw new Error('Informe o valor do filtro.');
  if (campo.tipo === 'inteiro' && !/^[+-]?\d+$/.test(literal)) throw new Error('Informe um número inteiro, sem separador de milhares.');
  if (campo.tipo === 'numero' && (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(literal) || !Number.isFinite(Number(literal)))) throw new Error('Informe um número válido, com ponto decimal e sem separador de milhares.');
  if (campo.tipo === 'booleano' && !['true', 'false'].includes(literal)) throw new Error('Escolha verdadeiro ou falso.');
  if (campo.tipo === 'data' || campo.tipo === 'dataHora') {
    const data = literal.slice(0, 10);
    const instante = new Date(`${data}T00:00:00Z`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data) || !Number.isFinite(instante.getTime()) || instante.toISOString().slice(0, 10) !== data || (campo.tipo === 'data' ? literal !== data : !/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(literal))) throw new Error('Informe uma data válida.');
  }
  const conteudo = operador === 'PropertyIsLike' ? `*${literal.replace(/[!*?]/g, '!$&')}*` : literal;
  const atributos = operador === 'PropertyIsLike' ? ' wildCard="*" singleChar="?" escapeChar="!"' : '';
  return envolver(campo, `<fes:${operador}${atributos}><fes:ValueReference>${escaparXML(campo.referencia)}</fes:ValueReference><fes:Literal>${escaparXML(conteudo)}</fes:Literal></fes:${operador}>`);
}

export function filtroEspacial(campo: CampoWFS, relacao: string, geometria: GeometriaFiltro): string {
  if (campo.tipo !== 'geometria' || !RELACOES_ESPACIAIS.some(op => op.id === relacao)) throw new Error('Escolha a propriedade geométrica e a relação espacial.');
  const pontos = geometria.coordenadas;
  if (!pontos.length || pontos.some(([x, y]) => !Number.isFinite(x) || !Number.isFinite(y) || x < -180 || x > 180 || y < -90 || y > 90)) throw new Error('Desenhe uma geometria válida em longitude/latitude.');
  let gml: string;
  const crs = 'xmlns:gml="http://www.opengis.net/gml/3.2" srsName="urn:ogc:def:crs:OGC::CRS84"';
  if (geometria.tipo === 'Point' && pontos.length === 1) {
    gml = `<gml:Point ${crs}><gml:pos>${pontos[0].join(' ')}</gml:pos></gml:Point>`;
  } else if (geometria.tipo === 'Polygon') {
    const primeiro = pontos[0], ultimo = pontos.at(-1)!;
    const area = pontos.slice(1).reduce((soma, ponto, i) => soma + pontos[i][0] * ponto[1] - ponto[0] * pontos[i][1], 0);
    if (pontos.length < 4 || primeiro[0] !== ultimo[0] || primeiro[1] !== ultimo[1] || Math.abs(area) < 1e-12 || Math.max(...pontos.map(p => p[0])) - Math.min(...pontos.map(p => p[0])) > 180) throw new Error('Desenhe um polígono fechado, com área e sem cruzar o antimeridiano.');
    gml = `<gml:Polygon ${crs}><gml:exterior><gml:LinearRing><gml:posList>${pontos.map(p => p.join(' ')).join(' ')}</gml:posList></gml:LinearRing></gml:exterior></gml:Polygon>`;
  } else throw new Error('Geometria de referência incompatível.');
  return envolver(campo, `<fes:${relacao}><fes:ValueReference>${escaparXML(campo.referencia)}</fes:ValueReference>${gml}</fes:${relacao}>`);
}

/** Validação dos campos sem dependência de DOM ou renderizador. */
export function lerLimitesWFS(count: string, bbox: string): FiltrosWFS {
  const filtros: FiltrosWFS = {};
  if (count.trim()) {
    const numero = Number(count);
    if (!/^\d+$/.test(count.trim()) || !Number.isSafeInteger(numero) || numero <= 0) throw new Error('Informe um limite inteiro positivo.');
    filtros.count = numero;
  }
  if (bbox.trim()) {
    const partes = bbox.split(',');
    const valores = partes.map(Number);
    if (partes.length !== 4 || partes.some(p => !p.trim()) || valores.some(v => !Number.isFinite(v))) throw new Error('Informe quatro coordenadas válidas separadas por vírgula.');
    const [oeste, sul, leste, norte] = valores;
    if (oeste < -180 || leste > 180 || sul < -90 || norte > 90 || oeste >= leste || sul >= norte) throw new Error('O retângulo deve respeitar longitude -180 a 180, latitude -90 a 90 e mínimos menores que máximos.');
    filtros.bbox = [oeste, sul, leste, norte];
  }
  return filtros;
}

