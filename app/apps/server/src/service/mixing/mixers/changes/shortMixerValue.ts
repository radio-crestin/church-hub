import { configurationOf } from './configurationParam'
import type { MixParamValue, MixValue } from '../../types'

/**
 * A value of a change as a list shows it. A whole mixer or saved configuration is only its name there: what it holds
 * is long (a console's scene), and Undo reads it from the log.
 */
export function shortMixerValue(
  { target, param }: Pick<MixValue, 'target' | 'param'>,
  value: MixParamValue | null,
): MixParamValue | null {
  const isWhole =
    target.kind === 'mixer' &&
    (param === 'saved' || configurationOf(param) !== null)
  if (!isWhole || !value) return value
  const { name, mixer } = JSON.parse(String(value))
  return JSON.stringify({ name: name ?? mixer?.name ?? null })
}
