import { useTranslation } from 'react-i18next'

import { modeLabel } from '../../acoustics/modeLabel'
import type { RoomMode } from '../../acoustics/types'

/** Where the room booms or drops out: the peaks and dips the measurement found, with the room mode near each. */
export function ModeList({ modes }: { modes: RoomMode[] }) {
  const { t } = useTranslation('mixing')
  return (
    <section className="flex flex-col gap-2" data-testid="room-modes">
      <h3 className="text-sm font-semibold text-fg">
        {t('rooms.acoustics.modes')}
      </h3>
      <ul className="flex flex-col gap-1 text-sm">
        {modes.map((mode) => (
          <li key={mode.freqHz} className="tabular-nums text-fg-body">
            {modeLabel(t, mode)}
          </li>
        ))}
      </ul>
    </section>
  )
}
