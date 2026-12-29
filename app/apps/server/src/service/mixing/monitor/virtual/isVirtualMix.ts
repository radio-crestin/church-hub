import { BROADCAST_MIX, partOfMixKey } from './virtualMixKey'

/** The mix is the virtual mixer's, whole or one part of it; else the console's. */
export const isVirtualMix = (mixKey: string): boolean =>
  mixKey === BROADCAST_MIX || partOfMixKey(mixKey) !== null
