import type { TFunction } from 'i18next'

import type { Mixer } from '../../types'

/** What a virtual mixer mixes, in one line: the chosen console's sound, this computer's, or nothing yet. */
export function virtualMixerPlace(
  virtual: NonNullable<Mixer['virtual']>,
  mixers: Mixer[] | undefined,
  t: TFunction<'mixing'>,
): string {
  const feeding = mixers?.find((mixer) => mixer.active)
  if (virtual.fromConsole && feeding)
    return t('mixers.virtualFedBy', { name: feeding.name })
  return t(virtual.channels > 0 ? 'mixers.onComputer' : 'mixers.asleep')
}
