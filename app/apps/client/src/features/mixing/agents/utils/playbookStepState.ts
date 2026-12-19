import type {
  PlaybookRun,
  PlaybookStepState,
  StepStatus,
} from '../playbookTypes'

const GOING = new Set(['running', 'waiting-for-user'])

/**
 * How a step shows: the run's step while it goes, unless Church Hub sees it
 * done or someone marked it since the run's last report (a person's Skip);
 * else its state for the day.
 */
export function playbookStepState(
  number: number,
  status: StepStatus | undefined,
  run: PlaybookRun | null | undefined,
): PlaybookStepState {
  const state = status?.state ?? 'todo'
  const markedSince =
    status?.mark != null &&
    run != null &&
    status.mark.at >= Date.parse(run.updatedAt)
  if (
    run &&
    GOING.has(run.status) &&
    run.step === number &&
    state !== 'verified' &&
    !markedSince
  ) {
    return 'current'
  }
  return state
}
