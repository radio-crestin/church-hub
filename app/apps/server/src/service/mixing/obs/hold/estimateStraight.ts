import { cardSlip } from './cardSlip'
import { CARD_LATER_MS } from './estimateMix'
import { feedDelay } from './feedDelay'
import { OBS_FEED } from '../../broadcast/output/obsFeedNames'
import { mixingLogger } from '../../logger'
import { readAudioState } from '../inventory/readAudioState'
import type { ObsRequester } from '../obsRequester'
import { saveSyncState, syncState } from '../run/syncState'
import { setAudioOffset } from '../sync/setAudioOffset'

/**
 * The sound straight from the mixer was never lined up with the cameras, and Church Hub's mix, still playing, was: the
 * straight one gets the mix's offset, plus what the mix is later. Close, not measured: the page asks for the camera
 * test.
 */
export async function estimateStraight(
  obs: ObsRequester,
  inputName: string,
): Promise<void> {
  const state = syncState()
  const sounds = state.sounds ?? []
  if (sounds.some(({ name }) => name === inputName)) return
  if (!sounds.some(({ name }) => name === OBS_FEED)) return
  // Lined up by hand in OBS before: nearer than what can be worked out.
  if ((await readAudioState(obs, inputName))?.syncOffsetMs !== 0) return
  const [mix, delayMs] = await Promise.all([
    readAudioState(obs, OBS_FEED),
    feedDelay(obs),
  ])
  if (!mix || delayMs === null) return
  // An input OBS opened long ago has slipped with the card's clock by now.
  const slipMs = cardSlip(inputName)
  const offsetMs = Math.round(
    mix.syncOffsetMs + delayMs + CARD_LATER_MS - (slipMs ?? 0),
  )
  await setAudioOffset(obs, inputName, offsetMs)
  mixingLogger.info('OBS sound: the mixer input took its offset from the mix', {
    inputName,
    offsetMs,
  })
  state.sounds = [
    ...(state.sounds ?? []),
    {
      name: inputName,
      offsetMs,
      delayMs: slipMs,
      setMs: offsetMs,
      at: Date.now(),
      estimated: true,
    },
  ]
  saveSyncState()
}
