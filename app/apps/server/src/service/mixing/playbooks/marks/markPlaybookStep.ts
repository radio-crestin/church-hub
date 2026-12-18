import { deletePlaybookMark } from './deletePlaybookMark'
import { markDay } from './markDay'
import { MixingInputError } from '../../console/mixingErrors'
import type { ToolCaller } from '../../mcp/types'
import { getPlaybook } from '../getPlaybook'
import { markStep } from '../runs/markStep'

/** A step marked done or skipped by hand, or its mark cleared. */
export function markPlaybookStep(
  playbookId: string,
  step: number,
  state: 'done' | 'skipped' | 'clear',
  caller: ToolCaller,
): void {
  const detail = getPlaybook(playbookId)
  if (!detail.playbook.steps[step - 1]) {
    throw new MixingInputError(
      `No step ${step}; "${playbookId}" has ${detail.playbook.steps.length} steps`,
    )
  }
  if (state === 'clear') {
    deletePlaybookMark(markDay(detail.playbook.cadence), playbookId, step)
  } else {
    markStep(detail, step, state, caller, null)
  }
}
