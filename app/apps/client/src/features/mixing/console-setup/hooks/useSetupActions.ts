import { useMixingToolAction } from '../../agents/hooks/useMixingToolAction'
import type { PlanChoices } from '../types'

/** Plan from the stage, apply (a person, after the review) and undo. */
export function useSetupActions() {
  const plan = useMixingToolAction<Partial<PlanChoices>>(
    'setup',
    'console_setup_plan',
  )
  const apply = useMixingToolAction<{ setupId: string }>(
    'setup',
    'console_setup_apply',
  )
  const undo = useMixingToolAction<{ setupId: string }>(
    'setup',
    'console_setup_undo',
  )
  return { plan, apply, undo }
}
