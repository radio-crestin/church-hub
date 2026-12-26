import { MixingConflictError } from '../../../console/mixingErrors'
import { text } from '../../../planText/planText'
import { obsRequester } from '../../obsRequester'
import { aiMixingSources } from '../aiMixingSources'
import { hideAiMixing } from '../hideAiMixing'
import { showHidden } from '../showHidden'
import { shownItems } from '../shownItems'
import type { ObsSoundRoute } from '../types'
import { unmute } from '../unmute'

/** AI Mixing's own source in OBS: shown again where it was, or hidden with its backup. */
export const aiMixingRoute: ObsSoundRoute = {
  start: async () => {
    const obs = obsRequester()
    const names = new Set((await aiMixingSources(obs)).map((s) => s.name))
    if (names.size > 0) {
      await showHidden()
      if ((await shownItems(obs, names)).length > 0) {
        // The mixer's own inputs stay muted: it is the mixer's sound too.
        await unmute(({ mixer }) => !mixer)
        return
      }
    }
    throw new MixingConflictError(
      "AI Mixing's source isn't shown in any OBS scene: OBS would have no sound.",
      text('obsSound.noAiMixing'),
    )
  },
  stop: hideAiMixing,
}
