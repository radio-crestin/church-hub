import type { MixerTag } from '../../../mixing/mixers/types'
import type { MixerAutomation, MixerTrigger } from '../../types'
import { isForMixer } from '../drivers/mixerFor'
import type { ServiceMoment } from '../serviceMoment'

/** The lowest first: a song's automation wins over its scene's, and both over the normal mix. */
const ORDER: MixerTrigger['kind'][] = ['always', 'scene', 'song']

function applies(
  trigger: MixerTrigger,
  { obsScene, songId }: ServiceMoment,
): boolean {
  switch (trigger.kind) {
    case 'always':
      return true
    case 'scene':
      return obsScene !== null && trigger.scenes.includes(obsScene)
    case 'song':
      return songId !== null && trigger.songIds.includes(songId)
  }
}

/** The automations switched on that apply to this mixer at this moment, the lowest first; of two alike, the newer wins. */
export const activeAutomations = (
  automations: MixerAutomation[],
  moment: ServiceMoment,
  mixer: MixerTag,
): MixerAutomation[] =>
  automations
    .filter(
      ({ enabled, trigger, mixer: wanted }) =>
        enabled && isForMixer(wanted, mixer) && applies(trigger, moment),
    )
    .sort(
      (a, b) =>
        ORDER.indexOf(a.trigger.kind) - ORDER.indexOf(b.trigger.kind) ||
        a.id - b.id,
    )
