import { Loader2, MonitorPlay, X } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import type { BackgroundMedia } from '~/features/background-media/service/types'
import { Button } from '~/ui/button'
import { GalleryKindBadge } from './GalleryKindBadge'
import { GalleryMediaMeta } from './GalleryMediaMeta'
import { GalleryMediaName } from './GalleryMediaName'
import { GalleryPreviewMedia } from './GalleryPreviewMedia'
import type { GalleryPresentState } from '../types'

interface GalleryPreviewModalProps {
  /** The file to show; null keeps the dialog closed */
  media: BackgroundMedia | null
  onClose: () => void
  /** Shown only for someone who may present (control_room.control) */
  onPresent?: (media: BackgroundMedia) => void
  /** Whether the file is on its way to the screens, or there. */
  presentState: GalleryPresentState
}

/**
 * The file at full size — a native dialog, so Esc closes it and the app's
 * page shortcuts stay out of the way while it is open. Show leaves it open,
 * to say when the file is on the screens.
 */
export function GalleryPreviewModal({
  media,
  onClose,
  onPresent,
  presentState,
}: GalleryPreviewModalProps) {
  const { t } = useTranslation('gallery')
  const dialogRef = useRef<HTMLDialogElement>(null)
  const mouseDownTargetRef = useRef<EventTarget | null>(null)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (media && !dialog.open) dialog.showModal()
    if (!media && dialog.open) dialog.close()
  }, [media])

  // Close on a click on the backdrop, but not when a drag that started inside
  // (e.g. on the video's seek bar) ends outside.
  const handleClick = (event: React.MouseEvent<HTMLDialogElement>) => {
    if (
      event.target === dialogRef.current &&
      mouseDownTargetRef.current === dialogRef.current
    ) {
      onClose()
    }
  }

  const PresentIcon = presentState === 'pending' ? Loader2 : MonitorPlay

  return (
    <dialog
      ref={dialogRef}
      data-testid="gallery-preview-modal"
      aria-label={t('item.preview')}
      onClose={onClose}
      onMouseDown={(event) => {
        mouseDownTargetRef.current = event.target
      }}
      onClick={handleClick}
      className="fixed inset-0 m-auto w-[calc(100vw-2rem)] max-w-5xl overflow-hidden rounded-xl bg-black p-0 text-white shadow-[0_12px_32px_rgba(0,0,0,0.55)] backdrop:bg-black/80"
    >
      {media && (
        <div className="flex flex-col">
          <div className="flex items-center justify-between gap-3 px-3 py-2">
            <div className="flex min-w-0 items-center gap-2">
              <GalleryKindBadge kind={media.kind} />
              <GalleryMediaName media={media} className="text-white" />
              {/* On a phone the name takes the room; the card has the rest. */}
              <GalleryMediaMeta
                media={media}
                className="text-white/70 max-sm:hidden"
              />
            </div>
            <div className="flex shrink-0 items-center gap-1">
              {onPresent ? (
                <Button
                  type="button"
                  size="sm"
                  data-testid="gallery-preview-present"
                  data-state={presentState}
                  disabled={presentState === 'pending'}
                  aria-pressed={presentState === 'live'}
                  onClick={() => onPresent(media)}
                  className={`pointer-coarse:h-11 ${presentState === 'live' ? 'bg-live-fill! hover:bg-live-fill/90!' : ''}`}
                >
                  <PresentIcon
                    className={`size-4 ${presentState === 'pending' ? 'animate-spin' : ''}`}
                    strokeWidth={1.5}
                    aria-hidden="true"
                  />
                  {presentState === 'live'
                    ? t('preview.onScreen')
                    : t('preview.present')}
                </Button>
              ) : (
                <span className="text-xs text-white/70">
                  {t('preview.cantPresent')}
                </span>
              )}
              <button
                type="button"
                data-testid="gallery-preview-close"
                onClick={onClose}
                aria-label={t('preview.close')}
                className="shrink-0 rounded-lg p-2 text-white/70 transition-colors hover:bg-white/10 hover:text-white pointer-coarse:p-3.5"
              >
                <X className="h-4 w-4" strokeWidth={1.5} />
              </button>
            </div>
          </div>
          <div className="flex items-center justify-center bg-black">
            <GalleryPreviewMedia key={media.id} media={media} />
          </div>
        </div>
      )}
    </dialog>
  )
}
