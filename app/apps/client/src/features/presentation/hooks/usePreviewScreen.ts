import { useMemo } from 'react'

import { useCanViewScreens } from './useCanViewScreens'
import { useScreen } from './useScreen'
import { useScreens } from './useScreens'
import type { Screen, ScreenWithConfigs } from '../types'
import { resolvePreviewScreen } from '../utils/resolvePreviewScreen'

/**
 * Resolve the screen used for operator-side previews (LivePreview, the song
 * stage editor), as chosen in Settings > Screens or from the preview's own
 * picker (see resolvePreviewScreen for the fallback to the main screen).
 *
 * `screen` is the fully-loaded screen (with content configs), undefined while
 * loading; `previewScreen` is its entry in the list, known sooner;
 * `isLoading` while either is still on its way; `canView`: false for a
 * user who may not see the screens (no preview screen ever comes).
 * `enabled: false` asks for no screen at all (a page showing no preview).
 */
export function usePreviewScreen({
  enabled = true,
}: {
  enabled?: boolean
} = {}): {
  screen: ScreenWithConfigs | undefined
  previewScreen: Screen | null
  isLoading: boolean
  canView: boolean
} {
  const { canView, isLoading: permissionsLoading } = useCanViewScreens()
  const { data: screens, isLoading: screensLoading } = useScreens({ enabled })

  const previewScreen = useMemo(() => resolvePreviewScreen(screens), [screens])

  const { data: screen, isLoading: screenLoading } = useScreen(
    previewScreen?.id ?? undefined,
  )

  return {
    screen,
    previewScreen,
    isLoading: permissionsLoading || screensLoading || screenLoading,
    canView,
  }
}
