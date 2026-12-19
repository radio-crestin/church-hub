import { useTranslation } from 'react-i18next'

import { EqCurve } from '../../components/detail/EqCurve'
import type { RingoutUi } from '../../question-ui/types'
import { NotchTable } from '../../rooms/components/ringout/NotchTable'
import { RingMarks } from '../../rooms/components/ringout/RingMarks'
import { notchBands } from '../../rooms/ringout/notchBands'

interface ShownRingoutProps {
  ui: RingoutUi
}

/** A ring-out as a picture, as the Ring-out tab draws it: the notches on the EQ curve, each ring named by its frequency, and the notches listed. */
export function ShownRingout({ ui }: ShownRingoutProps) {
  const { t } = useTranslation('mixing')
  return (
    <div className="flex max-w-md flex-col gap-2" data-testid="shown-ringout">
      <div className="relative">
        <EqCurve
          bands={notchBands(ui.notches)}
          label={t('rooms.tabs.ringout')}
          testId="shown-ringout-curve"
        />
        <RingMarks notches={ui.notches} rings={ui.rings} />
      </div>
      <NotchTable notches={ui.notches} />
    </div>
  )
}
