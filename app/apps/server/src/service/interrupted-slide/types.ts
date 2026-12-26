import type { PresentationState, TemporaryContent } from '../presentation/types'

/** The slide on the screens when Church Hub stopped without being closed. */
export interface InterruptedSlide {
  /** When it was put up (epoch ms). */
  shownAt: number
  content: TemporaryContent
  /** The program it is a step of, if any. */
  schedule: { id: number; title: string } | null
}

/** The interrupted slide with the rest of its state, as it is put back. */
export type InterruptedState = PresentationState & {
  temporaryContent: TemporaryContent
}
