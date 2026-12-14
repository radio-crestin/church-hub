import { mixingRequest } from './mixingRequest'
import type { LayerRef, MixLayer, MixValue } from '../types'
import { layerPath } from '../utils/layerPath'

/** Saves the default mix or an override with exactly these values. */
export function saveMixLayer(
  layer: LayerRef,
  values: MixValue[],
): Promise<MixLayer> {
  return mixingRequest<MixLayer>(`mixes/${layerPath(layer)}`, { values }, 'PUT')
}
