import { useTranslation } from 'react-i18next'

import { modeLabel } from '../../acoustics/modeLabel'
import type { RoomMode } from '../../acoustics/types'

/** How many are listed: the strongest, in frequency order. */
const SHOWN = 6

/** Where the room booms or drops out: the strongest peaks and dips the measurement found, with the room mode near each. */
export function ModeList({ modes }: { modes: RoomMode[] }) {
  const { t, i18n } = useTranslation('mixing')
  const strongest = [...modes]
    .sort((a, b) => Math.abs(b.gainDb) - Math.abs(a.gainDb))
    .slice(0, SHOWN)
    .sort((a, b) => a.freqHz - b.freqHz)
  return (
    <section className="flex flex-col gap-2" data-testid="room-modes">
      <h3 className="text-sm font-semibold text-fg">
        {t('rooms.acoustics.modes')}
      </h3>
      <ul className="flex flex-col gap-1 text-sm">
        {strongest.map((mode) => (
          <li key={mode.freqHz} className="tabular-nums text-fg-body">
            {modeLabel(t, mode, i18n.language)}
          </li>
        ))}
      </ul>
      {modes.length > SHOWN && (
        <p className="text-xs text-fg-hint">
          {t('rooms.acoustics.moreModes', { count: modes.length - SHOWN })}
        </p>
      )}
    </section>
  )
}
