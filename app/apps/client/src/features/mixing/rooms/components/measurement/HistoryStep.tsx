import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { StepCard } from './StepCard'
import type { Room } from '../../types'

interface HistoryStepProps {
  room: Room
  onOpen: (measurementId: string) => void
}

/** Step 3: the room's measurements, newest first, each opened in the Acoustics tab. */
export function HistoryStep({ room, onOpen }: HistoryStepProps) {
  const { t, i18n } = useTranslation('mixing')
  const measurements = [...room.measurements].sort((a, b) =>
    b.date.localeCompare(a.date),
  )
  return (
    <StepCard
      number={3}
      title={t('rooms.measure.history.title')}
      hint={t('rooms.measure.history.hint')}
      testId="room-measure-history"
    >
      {measurements.length === 0 ? (
        <p className="text-sm text-fg-hint">
          {t('rooms.measure.history.empty')}
        </p>
      ) : (
        <ul className="flex flex-col divide-y divide-line">
          {measurements.map((m) => (
            <li
              key={m.id}
              className="flex flex-wrap items-center justify-between gap-2 py-2"
              data-testid={`room-measurement-${m.id}`}
            >
              <div className="flex min-w-0 flex-col">
                <span className="text-sm font-medium text-fg">{m.title}</span>
                <span className="text-xs text-fg-hint">
                  {new Date(m.date).toLocaleString(i18n.language, {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                  })}
                  {' · '}
                  {t(`rooms.measure.kinds.${m.kind}`)}
                </span>
              </div>
              <Button
                variant="secondary"
                size="sm"
                className="max-md:h-11"
                onClick={() => onOpen(m.id)}
                data-testid={`room-measurement-${m.id}-open`}
              >
                {t('rooms.measure.history.open')}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </StepCard>
  )
}
