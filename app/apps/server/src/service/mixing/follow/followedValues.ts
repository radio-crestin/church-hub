import type { EffectiveMixValue } from './types'

/**
 * What following last brought each parameter to, and from which layer. A
 * value is written when its moment comes (its layer starts or stops setting
 * it, or it is edited), not again at every other moment: a control moved by
 * hand in between stays where the hand left it. Keyed by mixValueKey;
 * forgotten when the mixer disconnects or following is paused, so the console
 * catches up whole.
 */
export const followedValues = new Map<string, string>()

/** A value and the layer that sets it, as followedValues keeps it. */
export const followedStamp = ({ scope, key, value }: EffectiveMixValue) =>
  JSON.stringify([scope, key, value.value])
