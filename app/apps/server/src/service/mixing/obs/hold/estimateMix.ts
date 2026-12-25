import { feedDelay } from './feedDelay'
import { heldOffset } from './heldOffset'
import { OBS_FEED } from '../../broadcast/output/obsFeedNames'
import { mixingLogger } from '../../logger'
import { pickOtherSound } from '../inventory/pickOtherSound'
import { readInventory } from '../inventory/readInventory'
import type { ObsRequester } from '../obsRequester'
import { saveSyncState, syncState } from '../run/syncState'
import { AUDIO_OFFSET_MIN_MS } from '../sync/planSync'
import { setAudioOffset } from '../sync/setAudioOffset'

/**
 * How much later than OBS Church Hub has the card's sound, in ms, which `feedDelay` leaves out: its recording buffer and
 * the mix's block. 11 to 29 ms in OBS 32, on a calm computer and on a busy one.
 */
export const CARD_LATER_MS = 20

/**
 * Church Hub's mix is new in this OBS, and the mixer's sound straight into it was already lined up with the cameras:
 * the mix gets that offset, less what it is later. Close, not measured: the page asks for the camera test.
 */
export async function estimateMix(obs: ObsRequester): Promise<void> {
  const sounds = syncState().sounds ?? []
  if (sounds.some(({ name }) => name === OBS_FEED)) return
  const inventory = await readInventory(obs)
  const mix = inventory.audioInputs.find(({ name }) => name === OBS_FEED)
  const straight = mix && pickOtherSound(inventory, mix)
  if (!straight || mix.syncOffsetMs !== 0 || straight.syncOffsetMs === 0) return
  const delayMs = await feedDelay(obs)
  if (delayMs === null) return
  // Its offset follows the card's clock, which the mix doesn't slip with: where it is with the card on time.
  const held = sounds.find(({ name }) => name === straight.name)
  const onTimeMs =
    held?.setMs === straight.syncOffsetMs
      ? heldOffset(held, 0)
      : straight.syncOffsetMs
  const offsetMs = Math.max(
    AUDIO_OFFSET_MIN_MS,
    Math.round(onTimeMs - (delayMs + CARD_LATER_MS)),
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
