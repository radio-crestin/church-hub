import type { UndoOptions } from './types'
import { isMixerValue } from '../../mixers/changes/isMixerValue'
import { readMixerValue } from '../../mixers/changes/readMixerValue'
import type { MixChange } from '../types'

/** The name of the mixer undoing this change would take off the list ('' when it has none); null when it takes none. */
export function removesMixer(
  { change, before, status, undoneBy }: MixChange,
  { force }: Pick<UndoOptions, 'force'>,
): string | null {
  if (!isMixerValue(change) || change.param !== 'saved') return null
  if (status !== 'applied' || before !== '') return null
  if (undoneBy !== null && !force) return null
  const now = readMixerValue(change)
  if (!now) return null
  const { name, mixer } = JSON.parse(String(now))
  return name ?? mixer?.name ?? ''
}
