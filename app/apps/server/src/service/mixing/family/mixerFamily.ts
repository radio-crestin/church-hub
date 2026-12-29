import type { ConsoleKind } from '../types'

/**
 * The mixers Church Hub drives, by how they work: each family has its own
 * parameters, strips, scene layout and USB routing. Everything else speaks
 * the common names (`/ch/01/mix/fader`), which each family's driver
 * translates into its mixer's own.
 */
export type MixerFamily = 'x32' | 'xair' | 'wing'

export const MIXER_FAMILIES: MixerFamily[] = ['x32', 'xair', 'wing']

const FAMILY_OF: Record<ConsoleKind, MixerFamily> = {
  x32: 'x32',
  // An offline X32.
  practice: 'x32',
  xair: 'xair',
  wing: 'wing',
}

export function mixerFamily(kind: ConsoleKind): MixerFamily {
  return FAMILY_OF[kind]
}
