import { isPortPlayed } from './isPortPlayed'
import { obsMark } from './obsMark'
import { broadcastRun } from '../../broadcast/engine/broadcastRun'
import { OBS_STRAIGHT } from '../../broadcast/output/obsFeedNames'
import { readBroadcast } from '../../broadcast/store/readBroadcast'
import { type InputSettings, readSettings } from '../inventory/readSettings'
import type { ObsRequester } from '../obsRequester'
import { readObsSound } from '../sound/store/readObsSound'

/**
 * Whose a sound named as Church Hub's is in OBS. `left`: an older version's,
 * which nobody plays any more and may have been another Church Hub's: it is
 * taken over when this one needs it, never removed.
 */
export type SoundOwner = 'this' | 'another' | 'left'

/** The port on this computer a feed reads: the mix's, or up to v0.1.118 also the backup's, one above it. */
function portOf(settings: InputSettings): number | null {
  const port = /^\w+:\/\/127\.0\.0\.1:(\d+)/.exec(String(settings.input))?.[1]
  return port ? Number(port) : null
}

/** A feed made up to v0.1.122, which has no mark: told by who plays on the port it reads. */
async function whoseOldFeed(settings: InputSettings): Promise<SoundOwner> {
  const port = portOf(settings)
  if (port === null) return 'left'
  const own = readBroadcast().config.output.port
  const isOwn = own !== 0 && (port === own || port === own + 1)
  const { running, starting } = broadcastRun()
  if (isOwn && (running || starting)) return 'this'
  if (await isPortPlayed(port)) return 'another'
  return isOwn ? 'this' : 'left'
}

export async function whoseSound(
  obs: ObsRequester,
  inputName: string,
): Promise<SoundOwner> {
  const settings = await readSettings(obs, inputName)
  const mark = settings.church_hub
  if (mark) return mark === obsMark().church_hub ? 'this' : 'another'
  if (inputName !== OBS_STRAIGHT) return whoseOldFeed(settings)
  // Made only by a Church Hub that remembers how OBS was before.
  return readObsSound().before ? 'this' : 'another'
}
