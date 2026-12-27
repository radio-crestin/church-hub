import { findMixer } from './findMixer'
import { resolveMixer } from '../resolveMixer'
import type { MixerRef, MixerTag } from '../types'

/** The mixer a call names, connected or not, else the chosen console: for what is only kept here, not written to it. */
export const namedMixer = (ref?: MixerRef): MixerTag =>
  ref ? findMixer(ref) : resolveMixer()
