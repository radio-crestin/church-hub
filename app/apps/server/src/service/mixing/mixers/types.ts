/**
 * Church Hub mixes on two kinds of mixer: the console in the room, changed
 * over OSC (`console`), and its own virtual mixer, which takes the console's
 * USB channels and processes them for the broadcast (`virtual`).
 */
export type MixerKind = 'console' | 'virtual'

/** The virtual mixer's id: one per computer, fed by the connected console. */
export const VIRTUAL_MIXER_ID = 'virtual'

/** Which mixer: a saved console by its id (Settings › Consoles), or the virtual mixer (`virtual`). */
export interface MixerRef {
  kind: MixerKind
  id: string
}

/** A mixer as changes, proposals and tool results name it. */
export interface MixerTag extends MixerRef {
  /** The console's saved name ("XR18 Main"), "Virtual mixer"; null for a console since forgotten. */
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

/** A mixer with its configurations (GET /api/mixing/mixers, list_mixers). */
export interface MixerSummary extends MixerTag {
  /** Consoles: its address. */
  console?: { kind: 'x32' | 'xair' | 'practice'; host: string; port: number }
  /** The connected console, or the virtual mixer while a console feeds it. */
  connected: boolean
  /** The mixer changes and proposals go to when none is named: the connected console. */
  active: boolean
  configurations: MixerConfiguration[]
  activeConfigId: number
  /** How many changes were made on it since its configuration was applied or saved (0: as saved; always 0 on the default one, which keeps itself). */
  editedSince: number
}
