import { useNavigate } from '@tanstack/react-router'
import { MonitorPlay } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { ScreenThumbnail } from './ScreenThumbnail'
import { usePreviewScreen } from '../hooks/usePreviewScreen'

/**
 * The way to the control room at the start of a phone's live bar: a small
 * picture of what is on the screens, outlined as live, the same at any width
 * (the picture says where it goes; its name is spoken). An account that may
 * not see the screens gets an icon in place of the picture.
 */
export function LiveThumbnailButton({
  testId,
  wide = true,
}: {
  testId: string
  /** Taking the row's free room; else as wide as the picture. */
  wide?: boolean
}) {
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
      className={`flex h-13 min-w-0 items-center justify-center rounded-lg bg-field px-1.5 text-fg active:bg-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-focus ${wide ? 'flex-1' : 'shrink-0'}`}
    >
      <span className="relative flex h-9 aspect-video shrink-0 items-center justify-center overflow-hidden rounded-md bg-black ring-2 ring-live">
        {canView ? (
          // Black while the screen is still on its way, like the screen itself.
          <span className="pointer-events-none absolute inset-0 flex items-center">
            {previewScreen && <ScreenThumbnail screenId={previewScreen.id} />}
          </span>
        ) : (
          <MonitorPlay size={20} strokeWidth={1.5} className="text-fg-label" />
        )}
      </span>
    </button>
  )
}
