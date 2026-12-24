import type { AiMixingBroadcast } from './files/aiMixingSchema'
import type { PlanText } from '../../planText/planText'
import type { BroadcastConfig } from '../types'

/** A file of AI Mixing's as it was read or sent: its name and its text. */
export interface AiMixingFile {
  name: string
  text: string
}

/** The sound card AI Mixing's engine ran on (audio-engine.json); null: it picked the mixer's own. */
export interface AiMixingCard {
  deviceId: string | null
  deviceName: string | null
  sampleRate: number
  bufferFrames: number
  /** How many Host FX chains it ran on the console: not the virtual mixer's. */
  hostFxSlots: number
}

/** AI Mixing's setup, read: where from, its mix, and its card where its file came too. */
export interface AiMixingSetup {
  /** The folder on this computer; null: files the person chose. */
  folder: string | null
  files: string[]
  /** Unix ms of the mix's file; null: chosen files. */
  modifiedAt: number | null
  /** Tells one state of the files from another: an import applies what its preview showed. */
  fingerprint: string
  mix: AiMixingBroadcast
  card: AiMixingCard | null
}

/** AI Mixing's mix as Church Hub's, and what of it can't come. */
export interface ConvertedMix {
  config: BroadcastConfig
  left: PlanText[]
}
