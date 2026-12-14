import { mixingRequest } from './mixingRequest'
import type { MixLayer } from '../types'

/** Saves what the mixer has now as the default mix (its own settings, or every strip's mute and fader). */
export function captureDefaultMix(): Promise<MixLayer> {
  return mixingRequest<MixLayer>('mixes/default/capture', {})
}
