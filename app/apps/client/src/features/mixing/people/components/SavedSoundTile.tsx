import { useTranslation } from 'react-i18next'

import { formatMoment } from '../../agents/utils/formatMoment'
import type { SavedSound } from '../types'

interface SavedSoundTileProps {
  sound: SavedSound
  /** The song it was saved for, by name; undefined for their usual sound. */
  songName?: string
}

/** One saved version of a performer's channel: what it was for, when, and its settings in plain lines. */
export function SavedSoundTile({ sound, songName }: SavedSoundTileProps) {
  const { t, i18n } = useTranslation('mixing')
  return (
    <li
      data-testid={`mixing-people-sound-${sound.id}`}
      className="flex min-w-0 flex-col gap-1.5 rounded-lg bg-field p-3"
    >
      <div className="min-w-0">
        <p className="truncate text-sm font-medium text-fg">
          {songName ?? t('people.sounds.usual')}
        </p>
        <p className="text-xs text-fg-hint">
          <span className="tabular-nums">
            {formatMoment(sound.savedAt, i18n.language)}
          </span>
          {` · ${t('stage.channel', { n: sound.channel })}`}
        </p>
      </div>
      {sound.why && <p className="text-xs text-fg-label">{sound.why}</p>}
      <ul className="flex flex-col gap-0.5 text-xs text-fg-label">
        {sound.summary.map((line) => (
          <li key={line} className="break-words">
            {line}
          </li>
        ))}
      </ul>
    </li>
  )
}
