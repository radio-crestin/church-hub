import type { StepState } from './types'
import type { PlaybookCheck } from '../checks/types'
import type { PlaybookMark } from '../marks/types'

/** A step's state from its check now and its mark (see StepState). */
export function stepState(
  check: PlaybookCheck | null,
  mark: PlaybookMark | undefined,
): StepState {
  if (check?.ok) return 'verified'
  if (mark?.state === 'skipped') return 'skipped'
  if (mark?.state === 'done') return check ? 'recheck' : 'done'
  return 'todo'
}
