import { liveSounds } from './liveSounds'
import { mixPlace } from './routes/mixInObs'
import { readObsSound } from './store/readObsSound'
import { upsertObsSound } from './store/upsertObsSound'
import type { ObsBefore } from './types'
import {
  OBS_FEED,
  OBS_FEED_NAMES,
  OBS_STRAIGHT,
} from '../../broadcast/output/obsFeedNames'
import { playingMixerId } from '../../mixers/virtual/playingMixerId'
import { readInventory } from '../inventory/readInventory'
import type { ObsRequester } from '../obsRequester'
import { syncState } from '../run/syncState'

/**
 * Church Hub is about to change OBS's sound or its sync: keeps how it was, for "put OBS back". After the first time,
 * only what OBS got since.
 */
export async function rememberBefore(obs: ObsRequester): Promise<void> {
  const saved = readObsSound()
  const before: ObsBefore = saved.before ?? {
    at: Date.now(),
    source: saved.source,
    mixer: playingMixerId(),
    mix: mixPlace(playingMixerId()),
    sounds: [],
    cameras: [],
    held: structuredClone(syncState().sounds ?? []),
  }
  const inventory = await readInventory(obs)
  // The mix itself, in an OBS that played it before anyone chose here.
  const ours = (name: string) =>
    name === OBS_STRAIGHT ||
    (OBS_FEED_NAMES.has(name) &&
      (name !== OBS_FEED || saved.before || before.source !== 'church-hub'))
  const known = new Set(before.sounds.map(({ name }) => name))
  const inputs = inventory.audioInputs.filter(
    ({ name }) => !ours(name) && !known.has(name),
  )
  const listed = new Set(inventory.audioInputs.map(({ name }) => name))
  const cameras = (await liveSounds(obs, inventory)).filter(
    ({ name }) => !listed.has(name) && !known.has(name),
  )
  const placed = new Set(before.cameras.map(({ name }) => name))
  upsertObsSound({
    before: {
      ...before,
      sounds: [
        ...before.sounds,
        ...inputs.map(({ name, muted, syncOffsetMs }) => ({
          name,
          muted,
          offsetMs: syncOffsetMs,
        })),
        ...cameras.map(({ name }) => ({ name, muted: false })),
      ],
      cameras: [
        ...before.cameras,
        ...inventory.cameras
          .filter(({ name }) => !placed.has(name))
          .map(({ name, renderDelayMs }) => ({ name, renderDelayMs })),
      ],
    },
  })
}
