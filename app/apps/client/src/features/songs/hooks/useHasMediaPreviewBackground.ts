import { useMemo } from 'react'

import { usePreviewScreen } from '~/features/presentation/hooks/usePreviewScreen'
import type { ScreenBackgroundConfig } from '~/features/presentation/types'
import { hasMediaPreviewBackground } from '../utils/hasMediaPreviewBackground'

/**
 * Whether the song page's previews draw an image or a video behind this song's
 * lyrics (see `hasMediaPreviewBackground`). False while the preview screen is
 * still loading, and on a page that shows no preview (`hasPreview: false`),
 * which then asks for no screen.
 */
export function useHasMediaPreviewBackground(
  songBackground: ScreenBackgroundConfig | null,
  hasPreview: boolean,
): boolean {
  const { screen } = usePreviewScreen({ enabled: hasPreview })
  return useMemo(
    () => hasPreview && hasMediaPreviewBackground(screen, songBackground),
    [hasPreview, screen, songBackground],
  )
}
