import { FAMILY_NAMES } from './familyNames'
import { mixerTraits } from './mixerTraits'
import { connectedSession } from '../console/consoleConnection'
import { MixingInputError } from '../console/mixingErrors'
import { text } from '../planText/planText'

const NAMES = {
  hostFx: 'Host FX',
  roomMeasurement: 'Measuring the room and ringing it out',
  consoleSetup: 'Setting the whole mixer up',
}

/** Refuses what the connected mixer can't do in Church Hub yet (mixerTraits), before anything is read or written. */
export function requireMixerFeature(feature: keyof typeof NAMES): void {
  const traits = mixerTraits(connectedSession().address.kind)
  if (traits[feature]) return
  throw new MixingInputError(
    `${NAMES[feature]} isn't available on a ${FAMILY_NAMES[traits.family]} yet.`,
    text(`conflict.notOnMixer.${feature}`, {
      mixer: FAMILY_NAMES[traits.family],
    }),
  )
}
