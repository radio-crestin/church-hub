import { feedDelay } from './feedDelay'
import { OBS_FEED } from '../../broadcast/output/obsFeedNames'
import { mixingLogger } from '../../logger'
import { pickOtherSound } from '../inventory/pickOtherSound'
import { readInventory } from '../inventory/readInventory'
import type { ObsRequester } from '../obsRequester'
import { saveSyncState, syncState } from '../run/syncState'
import { AUDIO_OFFSET_MIN_MS } from '../sync/planSync'
import { setAudioOffset } from '../sync/setAudioOffset'

/** How much of `feedDelay` the mixer's sound straight into OBS has too, in ms (measured in OBS 32). */
export const STRAIGHT_MS = 10

/**
 * Church Hub's mix is new in this OBS, and the mixer's sound straight into it was already lined up with the cameras:
 * the mix gets that offset, less what it is later. Close, not measured: the page asks for the camera test.
 */
export async function estimateMix(obs: ObsRequester): Promise<void> {
  if (syncState().sounds?.some(({ name }) => name === OBS_FEED)) return
  const inventory = await readInventory(obs)
  const mix = inventory.audioInputs.find(({ name }) => name === OBS_FEED)
  const straight = mix && pickOtherSound(inventory, mix)
  if (!straight || mix.syncOffsetMs !== 0 || straight.syncOffsetMs === 0) return
  const delayMs = await feedDelay(obs)
  if (delayMs === null) return
  const offsetMs = Math.max(
    AUDIO_OFFSET_MIN_MS,
    Math.round(straight.syncOffsetMs - (delayMs - STRAIGHT_MS)),
  )
  await setAudioOffset(obs, OBS_FEED, offsetMs)
  mixingLogger.info('OBS sound: the mix took its offset from the mixer input', {
    from: straight.name,
    offsetMs,
  })
  const state = syncState()
  state.sounds = [
    ...(state.sounds ?? []),
    {
      name: OBS_FEED,
      offsetMs,
      delayMs,
      setMs: offsetMs,
      at: Date.now(),
      estimated: true,
    },
  ]
  saveSyncState()
}
