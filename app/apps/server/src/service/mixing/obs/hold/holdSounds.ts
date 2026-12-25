import { heldOffset } from './heldOffset'
import { soundDelay } from './soundDelay'
import { obsConnection } from '../../../livestream/obs/websocket-client'
import { mixingLogger } from '../../logger'
import { readAudioState } from '../inventory/readAudioState'
import { obsRequester } from '../obsRequester'
import { isSyncTestRunning } from '../run/isSyncTestRunning'
import { saveSyncState, syncState } from '../run/syncState'
import { setAudioOffset } from '../sync/setAudioOffset'
import type { HeldSound } from '../types'

/** A change of the offset is a small seam in the sound: smaller ones than this wait. A video frame is 33 ms. */
const STEP_MS = 8
/** A delay first known this soon after the sound was put in place is the one it was put there with. */
const SAME_MS = 10 * 60_000

async function hold(sound: HeldSound): Promise<void> {
  const obs = obsRequester()
  const now = await readAudioState(obs, sound.name)
  // Moved by hand in OBS since: it is the user's.
  if (now?.syncOffsetMs !== sound.setMs) return
  if (sound.delayMs === undefined) return
  const delayMs = await soundDelay(obs, sound.name)
  // Not known now (OBS doesn't play it): its offset stays, for when it is heard again.
  if (delayMs === null) return
  if (sound.delayMs === null) {
    if (Date.now() - sound.at > SAME_MS) return
    sound.delayMs = await soundDelay(obs, sound.name, sound.at)
    saveSyncState()
  }
  const wanted = heldOffset(sound, delayMs)
  if (Math.abs(wanted - sound.setMs) < STEP_MS) return
  await setAudioOffset(obs, sound.name, wanted)
  mixingLogger.info('OBS sound: its offset follows its delay', {
    input: sound.name,
    from: sound.setMs,
    to: wanted,
  })
  sound.setMs = wanted
  saveSyncState()
}

/**
 * Keeps the mixer's sound in OBS where the camera test put it: when its delay changed (OBS or Church Hub started
 * again, the mix got slower, the card's clock drifted), its sync offset makes up for it. An offset changed by hand
 * in OBS is left alone.
 */
export async function holdSounds(): Promise<void> {
  if (!obsConnection.isConnected() || isSyncTestRunning()) return
  for (const sound of syncState().sounds ?? []) {
    try {
      await hold(sound)
    } catch (error) {
      mixingLogger.debug('OBS sound: its offset was not checked', {
        input: sound.name,
        error: String(error),
      })
    }
  }
}
