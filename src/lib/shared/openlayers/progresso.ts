export function percentualFeicoes(recebidas: number, total: number | undefined, carregando: boolean): number | undefined {
  if (total === undefined || !Number.isSafeInteger(total) || total < 0) return undefined;
  if (total === 0) return carregando ? 0 : 100;
  return Math.min(100, Math.max(0, Math.floor(recebidas * 100 / total)));
}
