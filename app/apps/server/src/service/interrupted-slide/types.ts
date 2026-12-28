import type { PresentationState, TemporaryContent } from '../presentation/types'

/** What the screens showed when Church Hub stopped without being closed. */
export type InterruptedState = PresentationState & {
  temporaryContent: TemporaryContent
}
