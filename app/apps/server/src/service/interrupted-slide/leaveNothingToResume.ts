import { forgetInterruptedSlide } from './interruptedRow'
import { saveWaitingWrites } from '../../db/writeSoon'
import { stopPresentation } from '../presentation/presentation-state'

/** The operator closed the app: the next start has nothing to offer. */
export function leaveNothingToResume(): void {
  stopPresentation()
  forgetInterruptedSlide()
  // Now, not a moment later: the app may be gone by then.
  saveWaitingWrites()
}
