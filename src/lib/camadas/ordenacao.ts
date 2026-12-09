export function reordenarCamadas<T extends { readonly id: string }>(camadas: T[], id: string, direcao: -1 | 1): T[] {
  const origem = camadas.findIndex(camada => camada.id === id);
  const destino = origem + direcao;
  if (origem < 0 || destino < 0 || destino >= camadas.length) return camadas;
  const ordenadas = [...camadas];
  [ordenadas[origem], ordenadas[destino]] = [ordenadas[destino], ordenadas[origem]];
  return ordenadas;
}
