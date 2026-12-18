import { useMixingToolAction } from '../../agents/hooks/useMixingToolAction'
import type { PlanChoices } from '../types'

/** A real X32 writes and reads back hundreds of values: far longer than the usual 15 s. */
const WRITE_TIMEOUT_MS = 120_000

/** Plan from the stage, apply (a person, after the review) and undo. */
export function useSetupActions() {
  const plan = useMixingToolAction<Partial<PlanChoices>>(
    'setup',
    'console_setup_plan',
  )
  const apply = useMixingToolAction<{ setupId: string }>(
    'setup',
    'console_setup_apply',
    { timeoutMs: WRITE_TIMEOUT_MS },
  )
  const undo = useMixingToolAction<{ setupId: string }>(
    'setup',
    'console_setup_undo',
    { timeoutMs: WRITE_TIMEOUT_MS },
  )
  return { plan, apply, undo }
}
