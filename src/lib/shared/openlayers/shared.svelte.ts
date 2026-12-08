import type Map from 'ol/Map.js';
import type { CamadaSelecionada } from './camadas';

export const mapper_ol = $state<{ map: Map | null }>({ map: null });
export const layerManager = $state<{ selectedLayers: CamadaSelecionada[] }>({ selectedLayers: [] });
