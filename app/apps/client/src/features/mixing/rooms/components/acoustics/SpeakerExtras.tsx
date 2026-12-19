import { useTranslation } from 'react-i18next'

import type { SpeakerSuggestions } from '../../acoustics/types'

/** What Apply writes besides the EQ: the level match, the delay and the polarity. */
export function SpeakerExtras({
  suggestions,
}: {
  suggestions: SpeakerSuggestions
}) {
  const { t } = useTranslation('mixing')
  const { gainDb, delayMs, invertPolarity } = suggestions
  const parts = [
    gainDb ? t('rooms.acoustics.extra.gain', { db: signed(gainDb) }) : null,
    delayMs
      ? t('rooms.acoustics.extra.delay', { ms: delayMs.toFixed(1) })
      : null,
    invertPolarity ? t('rooms.acoustics.extra.polarity') : null,
  ].filter((part) => part !== null)
  if (parts.length === 0) return null
  return (
    <p className="text-sm text-fg-label" data-testid="room-speaker-extras">
      {t('rooms.acoustics.extra.label', { list: parts.join(', ') })}
    </p>
  )
}

const signed = (db: number) => `${db > 0 ? '+' : ''}${db.toFixed(1)}`
