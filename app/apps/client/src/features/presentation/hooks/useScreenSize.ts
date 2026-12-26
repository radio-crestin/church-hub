import { useSocketValue } from '../socket/socketStore'
import type { ScreenSize } from '../types'

/**
 * The size the screen is drawn at: its open window's (the projector's real
 * resolution and proportions, as its page sees them), else the size it was
 * designed for. A preview laid out at it breaks its lines where the screen
 * does. Undefined until the screen is known.
 */
export function useScreenSize(
  screen: ({ id: number } & ScreenSize) | null | undefined,
): ScreenSize | undefined {
  const openSize = useSocketValue((info) =>
    screen ? info.screenSizes[screen.id] : undefined,
  )
  return openSize ?? screen ?? undefined
}
