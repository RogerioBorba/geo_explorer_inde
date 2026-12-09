export type TipoLinha = 'continua' | 'tracejada' | 'pontilhada';

export interface EstiloVetorial {
  corLinha: string;
  tipoLinha: TipoLinha;
  corPreenchimento: string;
  preencher: boolean;
}

export const ESTILO_VETORIAL_PADRAO: Readonly<EstiloVetorial> = Object.freeze({
  corLinha: '#3399cc', tipoLinha: 'continua', corPreenchimento: '#ffffff', preencher: true
});
