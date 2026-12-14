import { readMixLayer } from './readMixLayers'
import {
  type EffectiveMixValue,
  LAYER_ORDER,
  type MixLayer,
  type MixLayerScope,
  type ServiceMoment,
} from './types'
import { mixValueKey } from '../changes/mixValueKey'

function momentKey(scope: MixLayerScope, moment: ServiceMoment) {
  switch (scope) {
    case 'default':
      return ''
    case 'content':
      return moment.content
    case 'scene':
      return moment.obsScene
    case 'song':
      return moment.songId === null ? null : String(moment.songId)
  }
}

/** The layers that apply at this moment, the lowest first: the default, then the content's, the scene's and the song's overrides that exist. */
export function activeLayers(moment: ServiceMoment): MixLayer[] {
  return LAYER_ORDER.flatMap((scope) => {
    const key = momentKey(scope, moment)
    const layer = key === null ? null : readMixLayer(scope, key)
    return layer ? [layer] : []
  })
}

/** The layers merged by what each value sets: a later layer's value wins. */
export function effectiveMix(
  layers: MixLayer[],
): Map<string, EffectiveMixValue> {
  const mix = new Map<string, EffectiveMixValue>()
  for (const { scope, key, values } of layers) {
    for (const value of values)
      mix.set(mixValueKey(value.target, value.param), { value, scope, key })
  }
  return mix
}
