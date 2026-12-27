import { liveSounds } from './liveSounds'
import { obsSoundSource } from './obsSoundSource'
import { ownSource } from './ownSource'
import { whyNotMix } from './routes/whyNotMix'
import { readObsSound } from './store/readObsSound'
import type { ObsSoundSource } from './types'
import { obsConnection } from '../../../livestream/obs/websocket-client'
import { readBroughtOver } from '../../broadcast/aiMixing/broughtOver'
import { serviceLiveNow } from '../../measure/live/serviceLiveNow'
import type { PlanText } from '../../planText/planText'
import { readInventory } from '../inventory/readInventory'
import { obsRequester } from '../obsRequester'

export interface ObsSoundStatus {
  /**
   * null: OBS plays neither, or a sound of its own (`playsOwn`). While it isn't connected: Church Hub's, which it is
   * to play, unless this computer had another virtual mixer.
   */
  source: ObsSoundSource | null
  /** OBS plays another virtual mixer's sound, which Church Hub leaves as it is until someone chooses here. */
  playsOwn: boolean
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
}

/** A mix without channels or mixer is asked about each time: one a switch met may have them by now. */
const isPast = (failed: PlanText | null) =>
  failed?.key === 'obsSound.emptyMix' || failed?.key === 'obsSound.noMixer'

/** Whose sound OBS plays, and what it can be. */
export async function obsSoundStatus(): Promise<ObsSoundStatus> {
  const { source, hidden, waiting, failed, before } = readObsSound()
  const obs = obsConnection.isConnected() ? obsRequester() : null
  const hadAnother = hidden.length > 0 || readBroughtOver() !== null
  const unconnected = source ?? (hadAnother ? null : 'church-hub')
  const noMix = whyNotMix()?.text ?? null
  const now = obs ? await obsSoundSource(obs) : unconnected
  return {
    source: now,
    playsOwn: obs !== null && now === null && (await ownSource(obs)),
    obsConnected: obs !== null,
    live: serviceLiveNow(),
    waiting,
    problem: isPast(failed) ? noMix : (failed ?? noMix),
    own:
      obs && !before ? await liveSounds(obs, await readInventory(obs)) : null,
    setSince: before?.at ?? null,
  }
}
