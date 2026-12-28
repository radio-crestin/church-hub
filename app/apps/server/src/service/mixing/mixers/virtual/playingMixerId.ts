import { readVirtualMixers } from './store/readVirtualMixers'
import { VIRTUAL_MIXER_ID } from '../types'

/** The virtual mixer the engine plays, or would when it is switched on: what a call about "the mix" means. */
export const playingMixerId = (): string =>
  readVirtualMixers().playing ?? VIRTUAL_MIXER_ID
