import {
  calculatePixelBounds,
  clampBoundsToScreen,
  type PixelBounds,
} from './styleUtils'
import type { ContentType, ScreenWithConfigs } from '../../../types'

const DEFAULT_SIZE = {
  width: 10,
  widthUnit: '%' as const,
  height: 5,
  heightUnit: '%' as const,
}

/**
 * Where a screen's clock is drawn in a window of this size, in the window's
 * own pixels; nothing where this kind of slide shows no clock.
 */
export function clockBounds(
  screen: ScreenWithConfigs,
  contentType: ContentType,
  window: { width: number; height: number },
): PixelBounds | undefined {
  const { clockConfig } = screen.globalSettings
  if (!clockConfig || clockConfig.hidden) return undefined
  if (!screen.contentConfigs[contentType]?.clockEnabled) return undefined

  const { constraints } = clockConfig
  const bounds = clampBoundsToScreen(
    calculatePixelBounds(
      constraints,
      clockConfig.size ?? DEFAULT_SIZE,
      screen.width,
      screen.height,
    ),
    screen.width,
    screen.height,
  )
  const scaleX = window.width / screen.width
  const scaleY = window.height / screen.height
  const scale = Math.min(scaleX, scaleY)
  const width = bounds.width * scale
  const height = bounds.height * scale

  // Held by its right or bottom edge alone, it keeps its distance from it.
  const { left, right, top, bottom } = constraints
  const fromRight =
    right.unit === '%'
      ? (right.value / 100) * window.width
      : right.value * scaleX
  const fromBottom =
    bottom.unit === '%'
      ? (bottom.value / 100) * window.height
      : bottom.value * scaleY
  return {
    x:
      right.enabled && !left.enabled
        ? window.width - fromRight - width
        : bounds.x * scaleX,
    y:
      bottom.enabled && !top.enabled
        ? window.height - fromBottom - height
        : bounds.y * scaleY,
    width,
    height,
  }
}
