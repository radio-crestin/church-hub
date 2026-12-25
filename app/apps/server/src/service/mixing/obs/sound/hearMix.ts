import { muteOthers } from './muteOthers'
import { setMuted } from './setMuted'
import { OBS_FEED } from '../../broadcast/output/obsFeedNames'
import { obsRequester } from '../obsRequester'

/** OBS reads the broadcast mix: it is the room's one sound, whatever was heard or muted before. */
export async function hearMix(): Promise<void> {
  await Promise.all([
    setMuted(obsRequester(), OBS_FEED, false),
    muteOthers('church-hub'),
  ])
}
