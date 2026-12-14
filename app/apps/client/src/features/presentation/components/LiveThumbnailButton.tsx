import { useNavigate } from '@tanstack/react-router'
import { MonitorPlay } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { ScreenThumbnail } from './ScreenThumbnail'
import { usePreviewScreen } from '../hooks/usePreviewScreen'

/**
 * A small picture of what is on the screens, outlined as live; a tap opens
 * the control room. An account that may not see the screens gets the same
 * button with an icon in place of the picture.
 */
export function LiveThumbnailButton({ testId }: { testId: string }) {
  const { t } = useTranslation('presentation')
  const navigate = useNavigate()
  const { previewScreen, canView } = usePreviewScreen()

  return (
    <button
      type="button"
      onClick={() => navigate({ to: '/present' })}
      aria-label={t('livePreview.openControlRoom')}
      title={t('livePreview.openControlRoom')}
      data-testid={`${testId}-live-thumbnail`}
      className="relative h-11 aspect-video shrink-0 overflow-hidden rounded-lg bg-field ring-2 ring-live focus:outline-none focus-visible:ring-focus"
    >
      {canView ? (
        // Black while the screen is still on its way, like the screen itself.
        <span className="pointer-events-none absolute inset-0 flex items-center bg-black">
          {previewScreen && <ScreenThumbnail screenId={previewScreen.id} />}
        </span>
      ) : (
        <MonitorPlay
          size={20}
          strokeWidth={1.5}
          className="mx-auto text-fg-label"
        />
      )}
    </button>
  )
}
