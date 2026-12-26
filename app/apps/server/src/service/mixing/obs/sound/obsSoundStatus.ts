import { aiMixingSources } from './aiMixingSources'
import { liveSounds } from './liveSounds'
import { obsSoundSource } from './obsSoundSource'
import { whyNotMix } from './routes/whyNotMix'
import { readObsSound } from './store/readObsSound'
import type { ObsSoundSource } from './types'
import { obsConnection } from '../../../livestream/obs/websocket-client'
import {
  type BroughtOver,
  readBroughtOver,
} from '../../broadcast/aiMixing/broughtOver'
import { serviceLiveNow } from '../../measure/live/serviceLiveNow'
import type { PlanText } from '../../planText/planText'
import { readInventory } from '../inventory/readInventory'
import { obsRequester } from '../obsRequester'

export interface ObsSoundStatus {
  /** null: OBS plays none of them; while it isn't connected, Church Hub's is what it is to play. */
  source: ObsSoundSource | null
  /** What it can be here: AI Mixing only where its source is in OBS or its setup came over. */
  choices: ObsSoundSource[]
  obsConnected: boolean
  /** A service is live: a choice waits until that ends. */
  live: boolean
  /** Chosen during a service: switched to about a minute after it ends. */
  waiting: ObsSoundSource | null
  /** Why Church Hub's mix has no sound for OBS now, or couldn't be set in it. */
  problem: PlanText | null
  /**
   * The inputs that bring the room's sound into this OBS by itself, which Church Hub is to mute; null once someone let
   * it set OBS's sound.
   */
  own: { name: string; mixer: boolean }[] | null
  /** Since when Church Hub sets OBS's sound, epoch ms: OBS can be put back as it was then. */
  setSince: number | null
  /** When AI Mixing's setup came over, and what of it didn't. */
  broughtOver: BroughtOver | null
}

/** Whose sound OBS plays, and what it can be. */
export async function obsSoundStatus(): Promise<ObsSoundStatus> {
  const broughtOver = readBroughtOver()
  const { source, hidden, waiting, failed, before } = readObsSound()
  const obs = obsConnection.isConnected() ? obsRequester() : null
  const aiMixing =
    broughtOver !== null ||
    hidden.length > 0 ||
    (obs !== null && (await aiMixingSources(obs)).length > 0)
  const unconnected = source ?? (aiMixing ? 'ai-mixing' : 'church-hub')
  return {
    source: obs ? await obsSoundSource(obs) : unconnected,
    choices: [
      'church-hub',
      'mixer',
      ...(aiMixing ? (['ai-mixing'] as const) : []),
    ],
    obsConnected: obs !== null,
    live: serviceLiveNow(),
    waiting,
    problem: failed ?? whyNotMix()?.text ?? null,
    own:
      obs && !before ? await liveSounds(obs, await readInventory(obs)) : null,
    setSince: before?.at ?? null,
    broughtOver,
  }
}
