import { useDeferredValue } from 'react'
import { useTranslation } from 'react-i18next'

import { useDrawOneByOne } from './hooks/useDrawOneByOne'
import { SlideTypeThumbnail } from './SlideTypeThumbnail'
import type { ContentType, ScreenWithConfigs } from '../../types'

/** Every slide type a theme designs, in the order a service meets them. */
export const SLIDE_TYPES: ContentType[] = [
  'song',
  'song_first_slide',
  'song_last_slide',
  'bible',
  'bible_passage',
  'versete_tineri',
  'announcement',
  'empty',
  'screen_share',
]

interface SlideTypeStripProps {
  screen: ScreenWithConfigs
  selected: ContentType
  onSelect: (contentType: ContentType) => void
}

/**
 * A theme as a presentation: one slide per slide type, each drawn with the
 * theme and a sample, like PowerPoint's slide list. A click opens a slide.
 * While a setting is dragged the strip follows when there is time, so the
 * slide being edited and the control never wait for it.
 */
export function SlideTypeStrip({
  screen,
  selected,
  onSelect,
}: SlideTypeStripProps) {
  const { t } = useTranslation('presentation')
  const drawnScreen = useDeferredValue(screen)
  const drawnSlides = useDrawOneByOne(SLIDE_TYPES.length)

  return (
    <div
      data-testid="slide-type-strip"
      className="flex gap-3 overflow-x-auto p-2 md:w-48 md:flex-col md:overflow-x-hidden md:overflow-y-auto md:border-r border-b md:border-b-0 border-line bg-panel shrink-0"
    >
      {SLIDE_TYPES.map((contentType, index) => {
        const isSelected = contentType === selected
        return (
          <button
            key={contentType}
            type="button"
            aria-pressed={isSelected}
            data-testid={`screen-editor-slide-${contentType}`}
            onClick={() => onSelect(contentType)}
            className={`block w-36 shrink-0 rounded-lg p-1.5 text-left md:w-full ${
              isSelected ? 'bg-selected' : 'hover:bg-hover'
            }`}
          >
            <span
              className="relative block w-full overflow-hidden rounded bg-black"
              style={{ aspectRatio: `${screen.width} / ${screen.height}` }}
            >
              {index < drawnSlides && (
                <SlideTypeThumbnail
                  screen={drawnScreen}
                  contentType={contentType}
                />
              )}
            </span>
            <span className="mt-1 flex items-baseline gap-1.5 text-xs">
              <span className="text-fg-hint tabular-nums">{index + 1}</span>
              <span className="truncate font-medium text-fg-body">
                {t(`screens.contentTypes.${contentType}`)}
              </span>
            </span>
          </button>
        )
      })}
    </div>
  )
}
