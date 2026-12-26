/** The size a screen's window draws at, in its page's pixels. */
export interface ScreenSize {
  width: number
  height: number
}

interface OpenScreen extends ScreenSize {
  screenId: number
  /** Opened on this computer, where the projector is plugged in. */
  local: boolean
}

/** The largest side a window may say it has: past any display made. */
const MAX_SIDE = 16_384

/** Each open screen window, by its client's id; the one that spoke last is last. */
const openScreens = new Map<string, OpenScreen>()

const isSide = (value: unknown): value is number =>
  typeof value === 'number' && value > 0 && value <= MAX_SIDE

/** Keeps the size a screen window reported. False: not a size, ignored. */
export function reportScreenSize(
  clientId: string,
  payload: Record<string, unknown> | undefined,
  local: boolean,
): boolean {
  const { screenId, width, height } = payload ?? {}
  if (!Number.isInteger(screenId) || !isSide(width) || !isSide(height)) {
    return false
  }
  openScreens.delete(clientId)
  openScreens.set(clientId, {
    screenId: screenId as number,
    width,
    height,
    local,
  })
  return true
}

/** A window closed. True when it was showing a screen. */
export function forgetScreenSize(clientId: string): boolean {
  return openScreens.delete(clientId)
}

/**
 * The size each open screen is drawn at, by screen id: its window on this
 * computer before one opened elsewhere, and of several the last to report.
 */
export function screenSizes(): Record<number, ScreenSize> {
  const sizes: Record<number, ScreenSize> = {}
  for (const local of [false, true]) {
    for (const open of openScreens.values()) {
      if (open.local !== local) continue
      sizes[open.screenId] = { width: open.width, height: open.height }
    }
  }
  return sizes
}
