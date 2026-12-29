import type { ConsoleKind } from '../types'
/**
 * Church Hub mixes on two kinds of mixer: the console in the room, changed
 * over OSC (`console`), and its own virtual mixers, which mix this computer's
 * sound inputs (microphones, line in, the console over USB) on this computer
 * (`virtual`).
 */
export type MixerKind = 'console' | 'virtual'

/** The id of the virtual mixer every computer has from the start. */
export const VIRTUAL_MIXER_ID = 'virtual'

/** Which mixer: a saved console or a virtual mixer, by its id. */
export interface MixerRef {
  kind: MixerKind
  id: string
}

/** A mixer as changes, proposals and tool results name it. */
export interface MixerTag extends MixerRef {
  /** The console's saved name ("XR18 Main"), the virtual mixer's; null for one since removed. */
  name: string | null
}

/** A saved configuration of one mixer: the base the scene, song and live layers go on top of. */
export interface MixerConfiguration {
  id: number
  name: string
  /** The mixer's own first one (id 0), always there: not renamed, deleted or saved over. */
  isDefault?: true
  /** Unix ms (the default one's: 0). */
  createdAt: number
  updatedAt: number
}

/** The configuration a mixer is on: which one, and when it was applied or saved. */
export interface ActiveConfiguration {
  configId: number
  /** Unix ms. */
  appliedAt: number
  /** What a switch to it that stopped left unwritten: they count as edits, so it can be chosen again. */
  unwritten?: number
}

/** What a virtual mixer does now. */
export interface VirtualMixerState {
  /** The one the engine plays when it is switched on: many are saved, one plays at a time. */
  playing: boolean
  /** It is switched on. */
  enabled: boolean
  /** How many inputs it mixes; none: nothing to hear yet. */
  channels: number
  /** None of its inputs is this computer's own: its sound comes from the console over USB. */
  fromConsole: boolean
}

/** A mixer with its configurations (GET /api/mixing/mixers, list_mixers). */
export interface MixerSummary extends MixerTag {
  /** Consoles: its address. */
  console?: { kind: ConsoleKind; host: string; port: number }
  /** It can be changed now: the connected console; always for a virtual mixer, which is on this computer. */
  connected: boolean
  virtual?: VirtualMixerState
  /** The mixer changes and proposals go to when none is named: the connected console. */
  active: boolean
  configurations: MixerConfiguration[]
  activeConfigId: number
  /** How many changes were made on it since its configuration was applied or saved (0: as saved; always 0 on the default one, which keeps itself). */
  editedSince: number
}
