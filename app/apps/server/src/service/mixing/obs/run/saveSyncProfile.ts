import { pickCameras } from '../inventory/pickCameras'
import { pickMixerAudio } from '../inventory/pickMixerAudio'
import { pickOtherSound } from '../inventory/pickOtherSound'
import { readInventory } from '../inventory/readInventory'
import { obsRequester } from '../obsRequester'
import { upsertSyncProfile } from '../profiles/upsertSyncProfile'
import { readSyncSettings } from '../sync/readSyncSettings'
import type { SyncProfile } from '../types'

/** What OBS has now for these sources (the scene's cameras, else every used one), saved as a profile. */
export async function saveSyncProfile(
  name: string,
  sources: { audioInput?: string; cameras?: string[]; scene?: string } = {},
): Promise<SyncProfile> {
  const obs = obsRequester()
  const inventory = await readInventory(obs)
  const scene = sources.scene ?? null
  const { cameras } = await pickCameras(obs, inventory, sources.cameras, scene)
  const audio = await pickMixerAudio(obs, inventory, sources.audioInput)
  const settings = await readSyncSettings(
    obs,
    audio.name,
    cameras.map((c) => c.name),
    pickOtherSound(inventory, audio)?.name,
  )
  return upsertSyncProfile({ name, scene, settings, runId: null })
}
