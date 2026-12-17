import { useMediaQuery } from './useMediaQuery'

/**
 * Whether the window is phone-sized: narrower than Tailwind's `md`, where the
 * app swaps the sidebar for the tab bar at the bottom of the screen.
 */
export function useIsPhone(): boolean {
  return !useMediaQuery('(min-width: 768px)')
}
