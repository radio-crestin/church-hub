import { type BroughtOver, readBroughtOver } from './broughtOver'
import { whyNotCopy } from './whyNotCopy'
import { obsConnection } from '../../../livestream/obs/websocket-client'
import { VIRTUAL_MIXER_ID } from '../../mixers/types'
import { obsRequester } from '../../obs/obsRequester'
import { aiMixingSources } from '../../obs/sound/aiMixingSources'
import { readObsSound } from '../../obs/sound/store/readObsSound'
import type { PlanText } from '../../planText/planText'
import { readBroadcast } from '../store/readBroadcast'

export interface AiMixingCopyStatus {
  /** The virtual mixer is empty here and AI Mixing was used: its setup is offered. */
  offered: boolean
  /** Why it can't be copied now; null: it can. */
  why: PlanText | null
  /** When it was copied, and what of it wasn't, told until OBS plays it; null: it wasn't, or was undone. */
  copied: BroughtOver | null
}

/** Whether OBS has AI Mixing's source, shown or hidden. */
async function inObs(): Promise<boolean> {
  if (readObsSound().hidden.length > 0) return true
  if (!obsConnection.isConnected()) return false
  return (await aiMixingSources(obsRequester())).length > 0
}

/** Copying AI Mixing's setup into virtual mixer `mixerId`: whether it is offered, why it can't be done now, and what was copied. */
export async function aiMixingCopyStatus(
  mixerId: string,
): Promise<AiMixingCopyStatus> {
  const { why } = whyNotCopy(mixerId)
  const empty = readBroadcast(mixerId).config.channels.length === 0
  // No setup here and no source in OBS: this church never had AI Mixing.
  const used = why?.key !== 'aiMixing.cannot.notFound' || (await inObs())
  const inUse = readObsSound().source === 'church-hub'
  const brought = readBroughtOver()
  const cameHere = (brought?.mixerId ?? VIRTUAL_MIXER_ID) === mixerId
  return {
    offered: empty && used,
    why,
    copied: empty || inUse || !cameHere ? null : brought,
  }
}
