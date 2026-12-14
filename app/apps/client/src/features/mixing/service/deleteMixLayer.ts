import { mixingRequest } from './mixingRequest'
import type { LayerRef } from '../types'
import { layerPath } from '../utils/layerPath'

/** Removes an override: what it set goes back to the mix under it. */
export function deleteMixLayer(layer: LayerRef): Promise<unknown> {
  return mixingRequest(`mixes/${layerPath(layer)}`, undefined, 'DELETE')
}
