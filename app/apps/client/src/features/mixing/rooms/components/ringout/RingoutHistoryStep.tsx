import { useTranslation } from 'react-i18next'

import { RingoutHistoryRow } from './RingoutHistoryRow'
import type { MixState } from '../../../types'
import type { RingOutView } from '../../ringout/types'
import { StepCard } from '../measurement/StepCard'

interface RingoutHistoryStepProps {
  runs: RingOutView[]
  mix: MixState | undefined
  canControl: boolean
}

/** Step 3: the room's ring-outs, newest first, each undoable until undone. */
export function RingoutHistoryStep({
  runs,
  mix,
  canControl,
}: RingoutHistoryStepProps) {
  const { t } = useTranslation('mixing')
  return (
    <StepCard
      number={3}
      title={t('rooms.ringout.history.title')}
      hint={t('rooms.ringout.history.hint')}
      testId="room-ringout-history"
    >
      {runs.length === 0 ? (
        <p className="text-sm text-fg-hint">
          {t('rooms.ringout.history.empty')}
        </p>
      ) : (
        <ul className="flex flex-col divide-y divide-line">
          {runs.map((run) => (
            <RingoutHistoryRow
              key={run.ringOutId}
              run={run}
              mix={mix}
              canControl={canControl}
            />
          ))}
        </ul>
      )}
    </StepCard>
  )
}
