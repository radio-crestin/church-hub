import { mixTargetKey } from './mixValueKey'
import type { MixChange } from '../types'

/** The strip a change belongs to (a send belongs to its channel), as mixTargetKey writes it; null for an effect or a raw address. */
export function changeStripKey({
  change: { target },
}: MixChange): string | null {
  if (target.kind === 'send') return `channel:${target.channel}`
  if (target.kind === 'fx' || target.kind === 'console') return null
  if (target.kind === 'headamp') return null
  return mixTargetKey(target)
}
