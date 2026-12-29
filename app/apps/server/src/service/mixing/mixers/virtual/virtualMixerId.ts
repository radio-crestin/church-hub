import { findVirtualMixer } from './findVirtualMixer'
import { playingMixerId } from './playingMixerId'

/** The virtual mixer a call names (refused when there is none), or the one that plays. */
export const virtualMixerId = (named?: string): string =>
  findVirtualMixer(named ?? playingMixerId()).id
