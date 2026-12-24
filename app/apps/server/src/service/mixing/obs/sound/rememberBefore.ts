import { liveSounds } from './liveSounds'
import { readObsSound } from './store/readObsSound'
import { upsertObsSound } from './store/upsertObsSound'
import {
  OBS_FEED_NAMES,
  OBS_STRAIGHT,
} from '../../broadcast/output/obsFeedNames'
import { readInventory } from '../inventory/readInventory'
import type { ObsRequester } from '../obsRequester'
import { syncState } from '../run/syncState'

/** Church Hub is about to set OBS's sound for the first time: keeps how it was, for "put OBS back". */
export async function rememberBefore(obs: ObsRequester): Promise<void> {
  const { before, source } = readObsSound()
  if (before) return
  const inventory = await readInventory(obs)
  const inputs = inventory.audioInputs.filter(
    ({ name }) => !OBS_FEED_NAMES.has(name) && name !== OBS_STRAIGHT,
  )
  const listed = new Set(inputs.map(({ name }) => name))
  const cameras = (await liveSounds(obs, inventory)).filter(
    ({ name }) => !listed.has(name),
  )
  upsertObsSound({
    before: {
      at: Date.now(),
      source,
      sounds: [
        ...inputs.map(({ name, muted, syncOffsetMs }) => ({
          name,
          muted,
          offsetMs: syncOffsetMs,
        })),
        ...cameras.map(({ name }) => ({ name, muted: false })),
      ],
      cameras: inventory.cameras.map(({ name, renderDelayMs }) => ({
        name,
        renderDelayMs,
      })),
      held: structuredClone(syncState().sounds ?? []),
    },
  })
}
