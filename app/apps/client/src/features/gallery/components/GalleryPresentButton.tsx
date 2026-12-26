import { Loader2, MonitorPlay } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import type { GalleryPresentState } from '../types'

interface GalleryPresentButtonProps {
  onPresent: () => void
  state: GalleryPresentState
  className?: string
}

/**
 * The icon button that puts a gallery file full screen on the displays, and
 * tells that it is on its way and that it is there (pressed again, a video
 * starts over).
 */
export function GalleryPresentButton({
  onPresent,
  state,
  className = '',
}: GalleryPresentButtonProps) {
  const { t } = useTranslation('gallery')
  const Icon = state === 'pending' ? Loader2 : MonitorPlay

  return (
    <button
      type="button"
      data-testid="gallery-item-present"
      data-state={state}
      onClick={onPresent}
      disabled={state === 'pending'}
      aria-pressed={state === 'live'}
      aria-label={state === 'live' ? t('item.onScreen') : t('item.present')}
      className={`inline-flex size-8 items-center justify-center rounded-lg transition-colors hover:bg-hover focus:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-focus pointer-coarse:size-11 ${
        state === 'live' ? 'text-live' : 'text-fg-label hover:text-fg'
      } ${className}`}
    >
      <Icon
        className={`size-4 ${state === 'pending' ? 'animate-spin' : ''}`}
        strokeWidth={1.5}
        aria-hidden="true"
      />
    </button>
  )
}
