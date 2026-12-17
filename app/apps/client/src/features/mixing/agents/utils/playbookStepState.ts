import type { PlaybookRun, PlaybookStepState } from '../playbookTypes'

/** A step is done before the run's step (and at it once the run is done), current at it, else to do. */
export function playbookStepState(
  number: number,
  run: PlaybookRun | undefined,
): PlaybookStepState {
  if (!run) return 'todo'
  if (number < run.step || (number === run.step && run.status === 'done')) {
    return 'done'
  }
  return number === run.step ? 'current' : 'todo'
}
