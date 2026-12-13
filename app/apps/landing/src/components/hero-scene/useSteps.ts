import { TOUR_STEPS } from '../../tour'
import { usePage } from '../PageContext'

/** The tour's steps with their words (stage.steps, in the same order). */
export function useSteps() {
  const { stage } = usePage().strings
  if (stage.steps.length !== TOUR_STEPS.length) {
    throw new Error('stage.steps and TOUR_STEPS must list the same steps')
  }
  return TOUR_STEPS.map((step, index) => ({
    ...step,
    ...(stage.steps[index] as (typeof stage.steps)[number]),
  }))
}
