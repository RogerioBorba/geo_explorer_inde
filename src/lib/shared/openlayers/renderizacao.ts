export const LIMIAR_CAMADA_VOLUMOSA = 3_000;

export function camadaVolumosa(quantidade?: number, recebidas = 0): boolean {
  return (quantidade ?? 0) >= LIMIAR_CAMADA_VOLUMOSA || recebidas >= LIMIAR_CAMADA_VOLUMOSA;
}
