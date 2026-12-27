import type { TFunction } from 'i18next'

import type { Mixer } from '../types'
import { virtualMixerPlace } from '../virtual/utils/virtualMixerPlace'

/** Where a mixer is, as people read it: "192.168.1.20", what a demo is, or what a virtual one mixes. */
export function mixerPlace(
  mixer: Mixer,
  mixers: Mixer[] | undefined,
  t: TFunction<'mixing'>,
): string {
  if (mixer.virtual) return virtualMixerPlace(mixer.virtual, mixers, t)
  if (mixer.console?.kind === 'practice') return t('mixersPage.demoPlace')
  return mixer.console?.host ?? ''
}
