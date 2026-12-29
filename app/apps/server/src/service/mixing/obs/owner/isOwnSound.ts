import { obsMark } from './obsMark'
import { readOldSounds } from './oldSounds'
import { OBS_STRAIGHT } from '../../broadcast/output/obsFeedNames'
import { ifInObs } from '../inventory/ifInObs'
import { readSettings } from '../inventory/readSettings'
import type { ObsRequester } from '../obsRequester'

/** The port on this computer a feed reads: its mix's, or up to v0.1.118 also the backup's, one above it. */
const PORT = /^\w+:\/\/127\.0\.0\.1:(\d+)/

/** One without a mark was made up to v0.1.122: this one's only where the update found it to be. */
function isOwnOldSound(inputName: string, input: unknown): boolean {
  const old = readOldSounds()
  if (!old) return false
  if (inputName === OBS_STRAIGHT) return old.straight
  const port = Number(PORT.exec(String(input))?.[1])
  return old.ports.some((own) => port === own || port === own + 1)
}

/**
 * Whether this Church Hub made the sound, of those in OBS named as Church Hub's. One that is no longer in OBS, which
 * lists it a moment longer, is nobody else's.
 */
export async function isOwnSound(
  obs: ObsRequester,
  inputName: string,
): Promise<boolean> {
  const settings = await ifInObs(readSettings(obs, inputName))
  if (!settings) return true
  const { church_hub: mark, input } = settings
  return mark ? mark === obsMark().church_hub : isOwnOldSound(inputName, input)
}
