import { placeCameras } from './placeCameras'
import { placeSound } from './placeSound'
import type { ObsRequester } from '../obsRequester'
import type { AppliedSettings, SyncSettings } from '../types'

/**
 * Sets the sync in OBS: the mixer audio's sync offset (by both its ways into OBS, when both are known), and each
 * camera's Render Delay.
 */
export async function applySyncSettings(
  obs: ObsRequester,
  settings: SyncSettings,
): Promise<AppliedSettings> {
  const audio = await placeSound(obs, settings.audio)
  const other = settings.other && (await placeSound(obs, settings.other))
  return {
    audio,
    ...(other && { other }),
    ...(await placeCameras(obs, settings.cameras)),
  }
}
