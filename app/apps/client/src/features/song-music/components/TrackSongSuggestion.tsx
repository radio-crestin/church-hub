import { Sparkles } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { SuggestionButtons } from './SuggestionButtons'
import type { SongSuggestion } from '../types'

interface TrackSongSuggestionProps {
  suggestion: SongSuggestion
  isBusy: boolean
  onConfirm: () => void
  onReject: () => void
}

/** Under a track: the song Church Hub thinks it plays. */
export function TrackSongSuggestion({
  suggestion,
  isBusy,
  onConfirm,
  onReject,
}: TrackSongSuggestionProps) {
  const { t } = useTranslation('music')
  const { title } = suggestion.song

  return (
    <div
      className="col-span-full flex min-w-0 items-center gap-1.5 text-xs text-fg-hint"
      data-testid="song-suggestion"
    >
      <Sparkles
        className="h-3 w-3 shrink-0"
        strokeWidth={2}
        aria-hidden="true"
      />
      <span className="min-w-0 flex-1 truncate">
        {t('songs.suggested')} <span className="text-fg-body">{title}</span>
      </span>
      <SuggestionButtons
        confirmLabel={t('songs.confirm', { title })}
        rejectLabel={t('songs.reject', { title })}
        isBusy={isBusy}
        onConfirm={onConfirm}
        onReject={onReject}
      />
    </div>
  )
}
