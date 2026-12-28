import { addToScenes } from '../../../broadcast/output/addToScenes'
import { OBS_FEED, OBS_STRAIGHT } from '../../../broadcast/output/obsFeedNames'
import { MixingConflictError } from '../../../console/mixingErrors'
import { text } from '../../../planText/planText'
import { estimateStraight } from '../../hold/estimateStraight'
import { readInventory } from '../../inventory/readInventory'
import { removeInput } from '../../inventory/removeInput'
import { useRank } from '../../inventory/useRank'
import { obsRequester } from '../../obsRequester'
import { aiMixingNames } from '../aiMixingNames'
import { hideAiMixing } from '../hideAiMixing'
import { muteOthers } from '../muteOthers'
import { setMuted } from '../setMuted'
import { readObsSound } from '../store/readObsSound'
import { upsertObsSound } from '../store/upsertObsSound'
import { makeStraight } from '../straight/makeStraight'
import { pickStraight } from '../straight/pickStraight'
import { soundArrives } from '../straight/soundArrives'
import type { ObsSoundRoute } from '../types'

/** The sound straight from the mixer: the input OBS has for it, or one Church Hub makes. */
export const mixerRoute: ObsSoundRoute = {
  start: async () => {
    const obs = obsRequester()
    const inventory = await readInventory(obs)
    const { before } = readObsSound()
    const has = pickStraight(inventory, await aiMixingNames(obs), before)
    const name = has?.name ?? (await makeStraight(obs, inventory, before))
    if (name === OBS_STRAIGHT) await addToScenes(obs, name)
    // OBS has no levels of one that isn't in the scene on program: the person's own, as it was.
    const silent =
      (!has || useRank(has) === 'program') && !(await soundArrives(obs, name))
    if (silent) {
      if (!has) await removeInput(obs, OBS_STRAIGHT)
      throw new MixingConflictError(
        `OBS gets no sound from "${name}": its sound device didn't open.`,
        text('obsSound.mixerSilent', { name }),
      )
    }
    await estimateStraight(obs, name)
    // All at once: never both, never none.
    await Promise.all([
      setMuted(obs, name, false),
      ...inventory.audioInputs
        .filter((input) => input.name === OBS_FEED)
        .map(() => setMuted(obs, OBS_FEED, true)),
      hideAiMixing(),
      muteOthers('mixer', { keep: name }),
    ])
    // Its own again: "put OBS back" and an undo leave it as it is now.
    upsertObsSound({
      muted: readObsSound().muted.filter((input) => input.name !== name),
    })
  },
  stop: (_, playing) => muteOthers(playing, { mixersOnly: true }),
}
