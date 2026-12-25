import { useNavigate } from '@tanstack/react-router'
import { MonitorPlay } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { ScreenThumbnail } from './ScreenThumbnail'
import { usePreviewScreen } from '../hooks/usePreviewScreen'

/**
 * The way to the control room at the start of a phone's live bar: the
 * screen itself, one size on every page (only a phone under 360 px gets it
 * smaller), outlined as live while something is (the picture says where it
 * goes; its name is spoken). An account that may not see the screens gets
 * an icon in place of the picture.
 */
export function LiveThumbnailButton({
  testId,
  isLive,
}: {
  testId: string
  /** Something is on the screens: outlined in the projector's red. */
  isLive: boolean
}) {
  const { t } = useTranslation('presentation')
  const navigate = useNavigate()
  const { previewScreen, canView } = usePreviewScreen()

  return (
    <button
      type="button"
      onClick={() => navigate({ to: '/present' })}
      aria-label={t('livePreview.openControlRoom')}
      data-testid={`${testId}-live-thumbnail`}
      data-live={isLive ? 'true' : 'false'}
      className={`flex h-14 w-[min(6rem,26.5vw)] shrink-0 items-center justify-center overflow-hidden rounded-lg bg-black focus:outline-none focus-visible:ring-2 focus-visible:ring-focus ${isLive ? 'ring-2 ring-live' : 'ring-1 ring-line'}`}
    >
      {canView ? (
        // Black while the screen is still on its way, like the screen itself.
        <span className="pointer-events-none flex h-full max-w-full aspect-video items-center">
          {previewScreen && <ScreenThumbnail screenId={previewScreen.id} />}
        </span>
      ) : (
        <MonitorPlay size={22} strokeWidth={1.5} className="text-fg-label" />
      )}
    </button>
  )
}
