import { mixTargetKey } from './mixValueKey'
import { parseStripKey } from './parseStripKey'
import type { MixTarget, StripTarget } from '../types'

/** The strip a target belongs to (a send to its channel), to select it; null for an effect, a preamp or a raw address. */
export function targetStrip(target: MixTarget): StripTarget | null {
  if (target.kind === 'send') return { kind: 'channel', number: target.channel }
  return parseStripKey(mixTargetKey(target))
}
