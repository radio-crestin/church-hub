import type { Ballistics } from './ballistics'
import { meterColors } from './meterColors'
import { HOT_DB, meterPosition } from './meterScale'

/** What shows of a bar on a meter of this many pixels: the same, and it needs no drawing. */
export function meterBarLook(bar: Ballistics, pixels: number): string {
  const level = Math.round(pixels * meterPosition(bar.level))
  const peak = Math.round(pixels * meterPosition(bar.peak))
  return `${level} ${bar.peak > -90 ? peak : ''} ${bar.peak > HOT_DB}`
}

/**
 * One meter bar on a canvas: the level in `meter` green, in `meter-hot`
 * amber above -6 dBFS, on `bg-field`, and a peak tick in the colour of
 * where it sits.
 */
export function drawMeterBar(
  ctx: CanvasRenderingContext2D,
  x: number,
  width: number,
  height: number,
  bar: Ballistics,
): void {
  const colors = meterColors()
  ctx.fillStyle = colors.field
  ctx.fillRect(x, 0, width, height)
  const top = height * (1 - meterPosition(bar.level))
  const hotTop = height * (1 - meterPosition(HOT_DB))
  ctx.fillStyle = colors.meter
  ctx.fillRect(x, Math.max(top, hotTop), width, height - Math.max(top, hotTop))
  if (top < hotTop) {
    ctx.fillStyle = colors.meterHot
    ctx.fillRect(x, top, width, hotTop - top)
  }
  if (bar.peak > -90) {
    ctx.fillStyle = bar.peak > HOT_DB ? colors.meterHot : colors.meter
    ctx.fillRect(x, height * (1 - meterPosition(bar.peak)), width, 2)
  }
}
