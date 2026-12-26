import { inObsTurn } from './inObsTurn'
import { setMuted } from './setMuted'
import { readObsSound } from './store/readObsSound'
import { upsertObsSound } from './store/upsertObsSound'
import type { MutedInput } from './types'
import { ObsRequestError } from '../../../livestream/obs/ObsRequestError'
import { mixingLogger } from '../../logger'
import { obsRequester } from '../obsRequester'

/** Unmutes in OBS what Church Hub muted, where `which` says so; one removed from OBS since is let go. */
export function unmute(which: (input: MutedInput) => boolean): Promise<void> {
  return inObsTurn(async () => {
    const obs = obsRequester()
    const { muted } = readObsSound()
    const names = muted.filter(which).map(({ name }) => name)
    if (names.length === 0) return
    await Promise.all(
      names.map(async (name) => {
        try {
          await setMuted(obs, name, false)
        } catch (error) {
          if (!(error instanceof ObsRequestError)) throw error
          mixingLogger.info('OBS sound: a muted input is no longer in OBS', {
            name,
            error: String(error),
          })
        }
      }),
    )
    upsertObsSound({
      muted: readObsSound().muted.filter(({ name }) => !names.includes(name)),
    })
  })
}
