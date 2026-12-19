import { mixingRequest } from './mixingRequest'
import type { LayerRef, LayerValue, MixLayer } from '../types'
import { layerPath } from '../utils/layerPath'

/** Saves the default mix or an override with exactly these values. */
export function saveMixLayer(
  layer: LayerRef,
  values: LayerValue[],
): Promise<MixLayer> {
  return mixingRequest<MixLayer>(`mixes/${layerPath(layer)}`, { values }, 'PUT')
}
