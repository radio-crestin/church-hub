import { readyMixers } from './readyMixers'
import type { MixerDriver } from './types'
import { MixingNotConnectedError } from '../../../mixing/console/mixingErrors'
import type { MixerRef } from '../../../mixing/mixers/types'

/** Whether an automation for `wanted` (null: whichever console is connected) is for this mixer. */
export const isForMixer = (wanted: MixerRef | null, mixer: MixerRef) =>
  wanted
    ? wanted.kind === mixer.kind && wanted.id === mixer.id
    : mixer.kind === 'console'

/** The mixer an automation is for; throws when it doesn't answer. */
export function mixerFor(wanted: MixerRef | null): MixerDriver {
  const driver = readyMixers().find(({ mixer }) => isForMixer(wanted, mixer))
  if (!driver) throw new MixingNotConnectedError()
  return driver
}
