import type { LayerRef, MixLayerScope } from '../types'

const SCOPES: MixLayerScope[] = ['default', 'scene', 'song']

/** A layer in the page's address: `default`, `scene:Predica`, `song:12`. */
export function layerToParam({ scope, key }: LayerRef): string {
  return scope === 'default' ? 'default' : `${scope}:${key}`
}

export function layerFromParam(param: unknown): LayerRef | undefined {
  if (typeof param !== 'string') return undefined
  const [scope = '', ...rest] = param.split(':')
  if (!SCOPES.includes(scope as MixLayerScope)) return undefined
  return {
    scope: scope as MixLayerScope,
    key: scope === 'default' ? '' : rest.join(':'),
  }
}
