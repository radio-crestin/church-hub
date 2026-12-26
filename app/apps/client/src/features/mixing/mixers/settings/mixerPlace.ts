import type { TFunction } from 'i18next'

import type { Mixer } from '../types'

/** Where a mixer is, as people read it: "192.168.1.20", or what a demo is. */
export function mixerPlace(mixer: Mixer, t: TFunction<'mixing'>): string {
  if (mixer.console?.kind === 'practice') return t('mixersPage.demoPlace')
  return mixer.console?.host ?? ''
}
