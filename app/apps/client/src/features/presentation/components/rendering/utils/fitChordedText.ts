import { FIT_STEPS_PER_PX } from './calculateFontSize'
import { largestFittingStep } from './largestFittingStep'

/**
 * Largest lyrics size at or below `desired` at which the chorded text fits its
 * box. The text is measured as it is drawn, chords and all: a chord row adds
 * height, a chord wider than its word adds width, and only the rendered layout
 * knows how its lines wrapped.
 *
 * @param element the chorded text, as wide as its box, its height its own
 */
export function fitChordedText(
  element: HTMLElement,
  desired: number,
  minFontSize: number,
  maxWidth: number,
  maxHeight: number,
): number {
  if (maxWidth <= 0 || maxHeight <= 0 || desired <= 0) return desired
  const fits = (step: number) => {
    element.style.fontSize = `${step / FIT_STEPS_PER_PX}px`
    return (
      element.scrollHeight <= maxHeight + 0.5 &&
      element.scrollWidth <= maxWidth + 0.5
    )
  }
  const low = Math.ceil(minFontSize * FIT_STEPS_PER_PX)
  const high = Math.floor(desired * FIT_STEPS_PER_PX)
  if (fits(high)) return high / FIT_STEPS_PER_PX
  // Text that rewraps fills its box by area, so the size scales by the root.
  const overflow = Math.max(
    element.scrollHeight / maxHeight,
    element.scrollWidth / maxWidth,
  )
  const step = largestFittingStep(
    low,
    high - 1,
    high / Math.sqrt(overflow),
    fits,
  )
  return step < low ? minFontSize : step / FIT_STEPS_PER_PX
}
