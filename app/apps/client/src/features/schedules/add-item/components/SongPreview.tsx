import { Loader2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { useSong } from '~/features/songs/hooks/useSong'
import { stripHtmlTags } from '~/features/songs/utils/stripHtmlTags'

/** A song's slides, to read before it is added. */
export function SongPreview({ songId }: { songId: number }) {
  const { t } = useTranslation('schedules')
  const { data: song, isLoading } = useSong(songId)

  if (isLoading) {
    return (
      <div className="flex justify-center py-10">
        <Loader2 className="h-6 w-6 animate-spin text-fg-hint" />
      </div>
    )
  }
  if (!song?.slides.length) {
    return (
      <p className="py-8 text-center text-sm text-fg-hint">
        {t('modal.previewEmpty')}
      </p>
    )
  }
  return (
    <div className="grid gap-3 @lg:grid-cols-2">
      {song.slides.map((slide, index) => (
        <div
          key={slide.id}
          data-testid="add-schedule-item-preview-slide"
          className="rounded-lg border border-line bg-app p-3"
        >
          <div className="mb-1 text-xs font-medium text-fg-hint">
            {slide.label || `${index + 1}`}
          </div>
          <p className="whitespace-pre-wrap text-sm leading-relaxed text-fg-body">
            {stripHtmlTags(slide.content)}
          </p>
        </div>
      ))}
    </div>
  )
}
