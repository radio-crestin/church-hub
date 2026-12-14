import type { LayerRef } from '../types'

export function sameLayer(a: LayerRef | null, b: LayerRef | null): boolean {
  return !!a && !!b && a.scope === b.scope && a.key === b.key
}
