import {
  forgetInterruptedSlide,
  isInterruptedSlideWaiting,
} from './interruptedRow'
import { broadcastInterruptedSlide } from '../../websocket'

/** Takes the offer away, here and on every open page. */
export function dismissInterruptedSlide(): void {
  if (!isInterruptedSlideWaiting()) return
  forgetInterruptedSlide()
  broadcastInterruptedSlide()
}
