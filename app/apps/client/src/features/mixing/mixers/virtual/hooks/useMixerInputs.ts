import { useMixingTool } from '../../../agents/hooks/useMixingTool'
import { useMixingToolAction } from '../../../agents/hooks/useMixingToolAction'
import type { MixerInput } from '../types'

const TOOL = 'mixer_inputs'

/** The sound inputs a virtual mixer can take in; `lookAgain` finds what was plugged in since. */
export function useMixerInputs(enabled = true) {
  const { data, error } = useMixingTool<{ inputs: MixerInput[] }>(
    'broadcast',
    TOOL,
    {},
    enabled,
  )
  const look = useMixingToolAction<{ refresh: true }>('broadcast', TOOL)
  return {
    inputs: data?.inputs,
    error,
    isLooking: look.isPending,
    lookAgain: () => look.mutate({ refresh: true }),
  }
}
