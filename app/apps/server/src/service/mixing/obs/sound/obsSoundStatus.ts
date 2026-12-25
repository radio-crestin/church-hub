import { aiMixingSources } from './aiMixingSources'
import { readObsSound } from './store/readObsSound'
import type { ObsSoundSource } from './types'
import { obsConnection } from '../../../livestream/obs/websocket-client'
import {
  type BroughtOver,
  readBroughtOver,
} from '../../broadcast/aiMixing/broughtOver'
import { serviceLiveNow } from '../../measure/live/serviceLiveNow'
import { obsRequester } from '../obsRequester'

export interface ObsSoundStatus {
  source: ObsSoundSource
  /** What it can be here; one alone: there is nothing to choose. */
  choices: ObsSoundSource[]
  obsConnected: boolean
  /** A service is live: it is switched once that ends. */
  live: boolean
  /** When AI Mixing's setup came over, and what of it didn't. */
  broughtOver: BroughtOver | null
}

async function aiMixingInObs(): Promise<boolean> {
  if (!obsConnection.isConnected()) return false
  return (await aiMixingSources(obsRequester())).length > 0
}

/** Whose sound OBS plays, and what it can be: AI Mixing only where its source is in OBS or its setup came over. */
export async function obsSoundStatus(): Promise<ObsSoundStatus> {
  const broughtOver = readBroughtOver()
  const { source, hidden } = readObsSound()
  const aiMixing =
    broughtOver !== null || hidden.length > 0 || (await aiMixingInObs())
  return {
    // Nobody switched yet: OBS plays what it always did.
    source: source ?? (aiMixing ? 'ai-mixing' : 'church-hub'),
    choices: [...(aiMixing ? (['ai-mixing'] as const) : []), 'church-hub'],
    obsConnected: obsConnection.isConnected(),
    live: serviceLiveNow(),
    broughtOver,
  }
}
