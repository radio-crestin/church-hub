import type { Ballistics } from './ballistics'
import { meterColors } from './meterColors'
import { HOT_DB, meterPosition } from './meterScale'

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
