import { useNavigate } from '@tanstack/react-router'
import { MonitorPlay } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { ScreenThumbnail } from './ScreenThumbnail'
import { usePreviewScreen } from '../hooks/usePreviewScreen'

/**
 * The way to the control room at the start of a phone's live bar, taking the
 * row's free room: a small picture of what is on the screens, outlined as
 * live, then the page's name while the button has room for it. An account
 * that may not see the screens gets an icon in place of the picture.
 */
export function LiveThumbnailButton({
  testId,
  wide = true,
}: {
  testId: string
  /** Taking the row's free room, the word with it; else the picture alone. */
  wide?: boolean
}) {
  const { t } = useTranslation(['presentation', 'sidebar'])
  const navigate = useNavigate()
  const { previewScreen, canView } = usePreviewScreen()

  return (
    <button
      type="button"
      onClick={() => navigate({ to: '/present' })}
      aria-label={t('presentation:livePreview.openControlRoom')}
      title={t('presentation:livePreview.openControlRoom')}
      data-testid={`${testId}-live-thumbnail`}
      className={`flex h-13 min-w-0 items-center justify-center gap-1.5 rounded-lg bg-field px-1.5 text-fg active:bg-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-focus ${wide ? '@container flex-1' : 'shrink-0'}`}
    >
      <span className="relative flex h-9 aspect-video @max-[8rem]:h-7 shrink-0 items-center justify-center overflow-hidden rounded-md bg-black ring-2 ring-live">
        {canView ? (
          // Black while the screen is still on its way, like the screen itself.
          <span className="pointer-events-none absolute inset-0 flex items-center">
            {previewScreen && <ScreenThumbnail screenId={previewScreen.id} />}
          </span>
        ) : (
          <MonitorPlay size={20} strokeWidth={1.5} className="text-fg-label" />
        )}
      </span>
      {/* Shown only while the button has room for the picture and the word. */}
      {wide && (
        <span className="min-w-0 flex-1 truncate text-center text-sm font-medium @max-[8rem]:text-xs @max-[5.5rem]:hidden">
          {t('sidebar:tabs.present')}
        </span>
      )}
    </button>
  )
}
