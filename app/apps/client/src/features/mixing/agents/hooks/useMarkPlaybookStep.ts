import { useMixingToolAction } from './useMixingToolAction'
import type { PlaybookStatus } from '../playbookTypes'

export interface MarkStepInput {
  playbookId: string
  step: number
  state: 'done' | 'skipped' | 'clear'
}

/** The person ticks a step done or skipped, or clears its mark. */
export function useMarkPlaybookStep() {
  return useMixingToolAction<MarkStepInput, PlaybookStatus>(
    'playbooks',
    'app_mark_playbook_step',
  )
}
