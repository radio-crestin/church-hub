import { movedSince, stalled } from './surePlace'
import { cameraDevice } from '../inventory/cameraDevice'
import type { ObsRequester } from '../obsRequester'
import { syncState } from '../run/syncState'
import type { MeasureAgain, ObsInventory, SoundSync } from '../types'

/** Whether a camera the sound was lined up with is no longer as it was then. */
async function cameraChanged(
  obs: ObsRequester,
  { cameras }: ObsInventory,
): Promise<MeasureAgain | null> {
  const known = syncState().applied?.after.cameras ?? []
  const used = cameras.filter((c) => c.usedInScenes.length && !c.maybeOverlay)
  for (const { name, renderDelayMs } of used) {
    const then = known.find((c) => c.name === name)
    if (!then) return 'newCamera'
    if (then.renderDelayMs !== renderDelayMs) return 'changedInObs'
    if (then.device && then.device !== (await cameraDevice(obs, name))) {
      return 'newCamera'
    }
  }
  return null
}

/**
 * Whether the mixer's sound that OBS plays is lined up with the cameras, and why it must be measured again when it
 * isn't; null when OBS plays none (or more than one that could be meant).
 */
export async function soundSync(
  obs: ObsRequester,
  inventory: ObsInventory,
): Promise<SoundSync | null> {
  const heard = inventory.audioInputs.find(
    (a) => a.mixerCandidate === 'default' && !a.muted,
  )
  if (!heard) return null
  const { name } = heard
  const held = syncState().sounds?.find((sound) => sound.name === name)
  if (!held) return { name, measuredAt: null, again: 'never' }
  const estimated = held.estimated || movedSince(held)
  const measuredAt = estimated ? null : new Date(held.at).toISOString()
  if (held.setMs !== heard.syncOffsetMs) {
    return { name, measuredAt, again: 'changedInObs' }
  }
  if (stalled(name)) return { name, measuredAt, again: 'stalled' }
  const again = estimated ? 'estimated' : null
  return {
    name,
    measuredAt,
    again: again ?? (await cameraChanged(obs, inventory)),
  }
}
