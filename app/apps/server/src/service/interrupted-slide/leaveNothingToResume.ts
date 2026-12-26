import { forgetInterruptedSlide } from './interruptedRow'
import { stopPresentation } from '../presentation/presentation-state'

/** The operator closed the app: the next start has nothing to offer. */
export function leaveNothingToResume(): void {
  stopPresentation()
  forgetInterruptedSlide()
}
