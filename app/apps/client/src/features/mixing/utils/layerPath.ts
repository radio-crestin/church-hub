import type { LayerRef } from '../types'

/** A layer's path under /api/mixing/mixes: `default`, `song/12`, `scene/Predica`. */
export function layerPath({ scope, key }: LayerRef): string {
  return scope === 'default' ? 'default' : `${scope}/${encodeURIComponent(key)}`
}
