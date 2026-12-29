import { computerSound } from './computerSound'
import { liveSounds } from './liveSounds'
import { obsSoundSource } from './obsSoundSource'
import { ownSource } from './ownSource'
import { whyNotMix } from './routes/whyNotMix'
import { readObsSound } from './store/readObsSound'
import type { ObsSoundSource } from './types'
import { obsConnection } from '../../../livestream/obs/websocket-client'
import { readBroughtOver } from '../../broadcast/aiMixing/broughtOver'
import { serviceLiveNow } from '../../measure/live/serviceLiveNow'
import { playingMixerId } from '../../mixers/virtual/playingMixerId'
import { type PlanText, text } from '../../planText/planText'
import { readInventory } from '../inventory/readInventory'
import { obsRequester } from '../obsRequester'
import { anothersSound } from '../owner/anothersSound'

export interface ObsSoundStatus {
  /**
   * null: OBS plays neither, or a sound of its own (`playsOwn`). While it isn't connected: Church Hub's, which it is
   * to play, unless this computer had another virtual mixer or someone chose OBS's own sound.
   */
  source: ObsSoundSource | null
  /** The virtual mixer OBS plays, or is to play, by its id; null: none of Church Hub's. */
  mixer: string | null
  /** OBS plays another virtual mixer's sound, which Church Hub leaves as it is until someone chooses here. */
  playsOwn: boolean
  obsConnected: boolean
  /** A service is live: a choice waits until that ends. */
  live: boolean
  /** Chosen during a service: switched to about a minute after it ends. */
  waiting: ObsSoundSource | null
  /** The virtual mixer chosen then, by its id. */
  waitingMixer: string | null
  /** Why Church Hub can't set OBS's sound (another Church Hub's is in it), or why the virtual mixer asked about has no sound for OBS now, or couldn't be set in it. */
  problem: PlanText | null
  /**
   * The inputs that bring the room's sound into this OBS by itself, which Church Hub is to mute; null once someone let
   * it set OBS's sound.
   */
  own: { name: string; mixer: boolean }[] | null
  /** The input with which OBS records what this computer plays: a mixer OBS plays, heard here too, would be in it twice. */
  computerSound: string | null
  /** Since when Church Hub sets OBS's sound, epoch ms: OBS can be put back as it was then. */
  setSince: number | null
}

/** A mix without channels or mixer is asked about each time: one a switch met may have them by now. */
const isPast = (failed: PlanText | null) =>
  failed?.key === 'obsSound.emptyMix' || failed?.key === 'obsSound.noMixer'

/** Whose sound OBS plays, and what it can be; `mixerId`: the virtual mixer it could play, the one that plays by default. */
export async function obsSoundStatus(
  mixerId?: string,
): Promise<ObsSoundStatus> {
  const { source, hidden, waiting, waitingMixer, chosen, failed, before } =
    readObsSound()
  const obs = obsConnection.isConnected() ? obsRequester() : null
  const hadAnother = hidden.length > 0 || readBroughtOver() !== null
  const unconnected = source ?? (hadAnother || chosen ? null : 'church-hub')
  const noMix = whyNotMix(mixerId)?.text ?? null
  const now = obs ? await obsSoundSource(obs) : unconnected
  const isAnothers = obs !== null && (await anothersSound(obs))
  const ownProblem = isPast(failed) ? noMix : (failed ?? noMix)
  return {
    source: now,
    mixer: now === 'church-hub' ? playingMixerId() : null,
    playsOwn: obs !== null && now === null && (await ownSource(obs)),
    obsConnected: obs !== null,
    live: serviceLiveNow(),
    waiting,
    waitingMixer,
    problem: isAnothers ? text('obsSound.otherChurchHub') : ownProblem,
    own:
      obs && !before && !isAnothers
        ? await liveSounds(obs, await readInventory(obs))
        : null,
    computerSound: obs && (await computerSound(obs)),
    setSince: before?.at ?? null,
  }
}
