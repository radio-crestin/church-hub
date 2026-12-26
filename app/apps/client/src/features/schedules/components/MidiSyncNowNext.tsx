import { useTranslation } from 'react-i18next'

import { verseFirstLine } from '../utils/verseFirstLine'

export interface SyncVerse {
  label: string
  text: string
}

interface MidiSyncNowNextProps {
  verses: SyncVerse[]
  current: number
}

/** The verse on screen at this point of the music, large, and the next one. */
export function MidiSyncNowNext({ verses, current }: MidiSyncNowNextProps) {
  const { t } = useTranslation('schedules')
  const verse = verses[current]
  const next = verses[current + 1]
  return (
    <div
      className="rounded-xl bg-field px-4 py-3 text-fg"
      data-testid="schedule-midi-sync-now"
      data-verse={current}
    >
      <p className="text-xs font-medium tabular-nums text-fg-hint">
        {t('midi.verseOf', { current: current + 1, total: verses.length })}
        {verse?.label ? ` · ${verse.label}` : ''}
      </p>
      <p className="mt-1 line-clamp-3 whitespace-pre-line text-lg font-semibold leading-snug sm:text-xl">
        {verse?.text}
      </p>
      <p className="mt-2 truncate text-sm text-fg-label">
        {next
          ? `${t('midi.nextVerse')}: ${verseFirstLine(next.text)}`
          : t('midi.lastVerse')}
      </p>
    </div>
  )
}
