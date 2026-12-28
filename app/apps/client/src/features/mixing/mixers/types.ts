import type { MixerTag, RestoreResult } from '../types'

/** The virtual mixer the app's own links open (its id on the server). */
export const VIRTUAL_MIXER = { kind: 'virtual', id: 'virtual' } as const

/** A mixer's saved configuration: the base the OBS scene and song layers go on top of. */
export interface MixerConfiguration {
  id: number
  name: string
  /** The mixer's own first one, always there: not renamed, deleted or saved over. */
  isDefault?: true
  createdAt: number
  updatedAt: number
}

/** A mixer as the picker lists it (GET /api/mixing/mixers). */
export interface Mixer extends MixerTag {
  /** A console's address. */
  console?: { kind: 'x32' | 'xair' | 'practice'; host: string; port: number }
  /** It can be changed now: the connected console; always for a virtual mixer. */
  connected: boolean
  /** A virtual mixer's state: many are saved, one plays at a time. */
  virtual?: {
    /** The one that plays when switched on. */
    playing: boolean
    enabled: boolean
    channels: number
    /** None of its inputs is this computer's own: its sound comes from the console over USB. */
    fromConsole: boolean
  }
  /** The chosen console: where changes go. */
  active: boolean
  configurations: MixerConfiguration[]
  activeConfigId: number
  /** Changes people made on it since its configuration was applied or saved. */
  editedSince: number
}

/** A switch to a configuration, or its preview (`dryRun`). */
export interface ConfigurationSwitch extends RestoreResult {
  mixer: MixerTag
  configuration: { id: number; name: string }
  /** The virtual mixer's sections that differ (`hostFx`, `broadcast`). */
  sections: string[]
}
