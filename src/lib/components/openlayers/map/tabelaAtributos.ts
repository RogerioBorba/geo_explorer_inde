import type { AtributoFeicao } from '#lib/ogc/informacoes';

export function tabelaAtributos(feicoes: AtributoFeicao[][]): { colunas: string[]; linhas: string[][] } {
  const colunas = new Map<string, string>();
  const registros = feicoes.map(atributos => {
    const ocorrencias = new Map<string, number>();
    const valores = new Map<string, string>();
    for (const atributo of atributos) {
      const indice = ocorrencias.get(atributo.nome) ?? 0;
      ocorrencias.set(atributo.nome, indice + 1);
      const chave = JSON.stringify([atributo.nome, indice]);
      colunas.set(chave, atributo.nome);
      valores.set(chave, atributo.valor);
    }
    return valores;
  });
  return { colunas: [...colunas.values()], linhas: registros.map(valores => [...colunas.keys()].map(chave => valores.get(chave) ?? '—')) };
}
