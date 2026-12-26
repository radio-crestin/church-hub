import { recordSyncApplied } from './recordSyncApplied'
import { obsRequester } from '../obsRequester'
import { getSyncProfile } from '../profiles/getSyncProfile'
import { applySyncSettings } from '../sync/applySyncSettings'
import { readSyncSettings } from '../sync/readSyncSettings'
import type { AppliedSettings, SyncProfile, SyncSettings } from '../types'

/** Puts a saved profile back in OBS; returns the settings before and after (undo puts them back). */
export async function applySyncProfile(name: string): Promise<{
  profile: SyncProfile
  before: SyncSettings
  applied: AppliedSettings
}> {
  const profile = getSyncProfile(name)
  const obs = obsRequester()
  const before = await readSyncSettings(
    obs,
    profile.audio.name,
    profile.cameras.map((c) => c.name),
    profile.other?.name,
  )
  const applied = await applySyncSettings(obs, profile)
  recordSyncApplied(`the profile ${profile.name}`, before, applied)
  return { profile, before, applied }
}
