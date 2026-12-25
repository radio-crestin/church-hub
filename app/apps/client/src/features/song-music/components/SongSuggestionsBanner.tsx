import { Sparkles } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'

interface SongSuggestionsBannerProps {
  count: number
  isBusy: boolean
  onConfirmAll: () => void
}

/** Over a list of tracks: the songs suggested in it, confirmed at once. */
export function SongSuggestionsBanner({
  count,
  isBusy,
  onConfirmAll,
}: SongSuggestionsBannerProps) {
  const { t } = useTranslation('music')
  if (count === 0) return null

  return (
    <div
      data-testid="song-suggestions"
      className="mb-2 flex items-center gap-2.5 rounded-lg bg-field py-1.5 pr-1.5 pl-3 text-sm text-fg"
    >
      <Sparkles
        className="h-4 w-4 shrink-0 text-fg-label"
        strokeWidth={1.5}
        aria-hidden="true"
      />
      <span className="min-w-0 flex-1">
        {t('songs.suggestions', { count })}
      </span>
      <Button
        size="sm"
        onClick={onConfirmAll}
        disabled={isBusy}
        data-testid="song-suggestions-confirm-all"
      >
        {t('songs.confirmAll')}
      </Button>
    </div>
  )
}
