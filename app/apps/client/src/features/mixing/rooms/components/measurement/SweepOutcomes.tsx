import { useTranslation } from 'react-i18next'

import { saidText } from '../../../utils/saidText'
import type { SpeakerOutcome } from '../../measure/types'
import type { Speaker } from '../../types'

interface SweepOutcomesProps {
  outcomes: SpeakerOutcome[]
  speakers: Speaker[]
}

/** How each speaker's sweep went: its mic peak and warnings, or why it failed. */
export function SweepOutcomes({ outcomes, speakers }: SweepOutcomesProps) {
  const { t, i18n } = useTranslation('mixing')
  const nameOf = (id: string) => speakers.find((s) => s.id === id)?.name ?? id

  return (
    <ul
      className="flex flex-col divide-y divide-line"
      data-testid="room-sweep-outcomes"
    >
      {outcomes.map((outcome) => (
        <li
          key={outcome.speakerId}
          className="flex flex-col gap-0.5 py-2 text-sm"
          data-testid={`room-sweep-outcome-${outcome.speakerId}`}
        >
          <span className="font-medium text-fg">
            {nameOf(outcome.speakerId)}
          </span>
          {outcome.ok ? (
            <>
              <span className="text-fg-hint">
                {outcome.sharedWith
                  ? t('rooms.measure.speakers.shared', {
                      name: nameOf(outcome.sharedWith),
                    })
                  : t('rooms.measure.level.peak', {
                      db: outcome.peakDbfs.toFixed(1),
                    })}
              </span>
              {outcome.warnings.map((warning, i) => (
                <span key={warning} className="text-fg-hint">
                  {saidText(warning, outcome.warningTexts?.[i], t, i18n)}
                </span>
              ))}
            </>
          ) : (
            <span className="text-fg">
              {saidText(outcome.error, outcome.errorText, t, i18n)}
            </span>
          )}
        </li>
      ))}
    </ul>
  )
}
