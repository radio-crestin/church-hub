import { useMixingToolAction } from '../../agents/hooks/useMixingToolAction'
import type { Performer } from '../types'
import { type PerformerDraft, performerInput } from '../utils/performerDraft'

/** Saves a performer's profile: a new one when the draft has no id. */
export function useSavePerformer() {
  const action = useMixingToolAction<
    ReturnType<typeof performerInput>,
    Performer
  >('performers', 'performer_set')
  return {
    ...action,
    save: (draft: PerformerDraft, onSaved: (performer: Performer) => void) =>
      action.mutate(performerInput(draft), { onSuccess: onSaved }),
  }
}
