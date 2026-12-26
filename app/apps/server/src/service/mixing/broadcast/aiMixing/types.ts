import type { AiMixingBroadcast } from './files/aiMixingSchema'
import type { PlanText } from '../../planText/planText'
import type { BroadcastConfig } from '../types'

/** The sound card AI Mixing's engine ran on (audio-engine.json); no name or id: it picked the mixer's own. */
export interface AiMixingCard {
  deviceId: string | null
  deviceName: string | null
  sampleRate: number
  bufferFrames: number
  /** How many Host FX chains it ran on the console: not the virtual mixer's. */
  hostFxSlots: number
}

/** AI Mixing's setup, read from its folder on this computer: its mix, and its card where it saved one. */
export interface AiMixingSetup {
  folder: string
  mix: AiMixingBroadcast
  card: AiMixingCard | null
}

/** AI Mixing's mix as Church Hub's, and what of it can't come. */
export interface ConvertedMix {
  config: BroadcastConfig
  left: PlanText[]
}
