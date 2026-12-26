import { clearOfBox } from './clearOfBox'
import { type Box, countdownLayout } from './countdownLayout'
import { hasHours } from './formatTimeLeft'
import { secondsLeft } from './secondsLeft'
import type { ShownCountdown } from '../types'

interface Size {
  width: number
  height: number
}

/**
 * What a slide's text boxes keep to while a countdown is shown over them: the
 * part it leaves free. As they are when there is none, or on its own slide.
 * It stands where the `window` puts it (CountdownOverlay), clear of the
 * `clock` there, and the boxes are the `screen`'s own, which may have another
 * shape.
 */
export function countdownRoom(
  countdown: ShownCountdown | undefined,
  window: Size,
  screen: Size,
  clock: Box | undefined,
): (box: Box, align?: string) => Box {
  if (countdown?.config.display !== 'over' || !window.width || !window.height)
    return (box) => box
  const { box } = countdownLayout(
    countdown.config,
    window,
    hasHours(secondsLeft(countdown)),
    clock,
  )
  const [across, down] = [
    screen.width / window.width,
    screen.height / window.height,
  ]
  const taken = {
    x: box.x * across,
    y: box.y * down,
    width: box.width * across,
    height: box.height * down,
  }
  return (box, align) => clearOfBox(box, taken, align === 'center')
}
