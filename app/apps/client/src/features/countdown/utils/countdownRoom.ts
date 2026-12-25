import { clearOfBox } from './clearOfBox'
import { type Box, countdownLayout } from './countdownLayout'
import { hasHours } from './formatTimeLeft'
import { secondsLeft } from './secondsLeft'
import type { ShownCountdown } from '../types'

/**
 * What a slide's text boxes keep to while a countdown is shown over them: the
 * part it leaves free. As they are when there is none, or on its own slide.
 */
export function countdownRoom(
  countdown: ShownCountdown | undefined,
  screen: { width: number; height: number },
): (box: Box, align?: string) => Box {
  if (countdown?.config.display !== 'over') return (box) => box
  const { box: taken } = countdownLayout(
    countdown.config,
    screen,
    hasHours(secondsLeft(countdown)),
  )
  return (box, align) => clearOfBox(box, taken, align === 'center')
}
