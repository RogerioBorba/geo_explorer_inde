import type { FiltrosWFS } from '#lib/ogc/wfs/filtros';
import type { IWMSMetadataURL, IWMSStyle } from '#lib/ogc/wms/wmsCapabilities';
import type { EstiloVetorial } from '#lib/camadas/estiloVetorial';
import type { ConsultaWMS } from '#lib/ogc/informacoes';

interface CamadaSelecionadaBase {
  readonly id: string;
  readonly name: string;
  readonly title: string;
  readonly url: string;
  readonly metadata?: IWMSMetadataURL;
}

export interface ConfiguracaoWMS {
  consulta?: ConsultaWMS;
  version: string;
  projection: string;
  format: string;
  style: string;
  serviceId: string;
  origem: string;
  legenda?: string;
}

export interface ConfiguracaoWFS {
  filtros?: FiltrosWFS;
  version: string;
  endpoint: string;
  formato?: string;
  origem: string;
  serviceId: string;
  quantidade?: number;
  contando?: boolean;
  carregando: boolean;
  recebidas?: number;
  estilo: EstiloVetorial;
}

export interface CamadaWMS extends CamadaSelecionadaBase {
  readonly type: 'WMS';
  styles: IWMSStyle[];
  wms: ConfiguracaoWMS;
}

export interface CamadaWFS extends CamadaSelecionadaBase {
  readonly type: 'WFS';
  wfs: ConfiguracaoWFS;
}

export type CamadaSelecionada = CamadaWMS | CamadaWFS;
