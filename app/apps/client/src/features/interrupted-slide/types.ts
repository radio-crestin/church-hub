import type { TemporaryContent } from '~/features/presentation/types'

/**
 * The slide on the screens when Church Hub stopped without being closed
 * (server service/interrupted-slide).
 */
export interface InterruptedSlide {
  /** When it was put up (epoch ms). */
  shownAt: number
  content: TemporaryContent
  /** The program it is a step of, if any. */
  schedule: { id: number; title: string } | null
}
