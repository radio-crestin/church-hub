import { useHostFxValueText } from './useHostFxValueText'
import type { MixChange, MixParamValue } from '../../types'

export interface HostFxChangeText {
  param: string
  before: string
  after: string
}

/**
 * A Host FX change as Changes shows it, in the person's language: the
 * parameter and its values before and after (useHostFxValueText); null for
 * a console change.
 */
export function useHostFxChangeText(
  change: MixChange,
  asked: MixParamValue | null,
): HostFxChangeText | null {
  const text = useHostFxValueText(change.change.target.kind === 'hostfx')
  const before = text(change.change, change.before)
  const after = text(change.change, asked)
  if (!before || !after) return null
  return { param: after.param, before: before.value, after: after.value }
}
