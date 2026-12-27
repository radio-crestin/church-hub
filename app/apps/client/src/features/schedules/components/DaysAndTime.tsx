import { useTranslation } from 'react-i18next'

import { TimeField } from '~/ui/input'
import { weekdayName } from '~/utils/weekdayName'
import type { StartOnDays } from '../types'

const WEEK = [1, 2, 3, 4, 5, 6, 0]

interface DaysAndTimeProps {
  value: StartOnDays
  /** `from` is '' while the time typed is no time yet. */
  onChange: (value: StartOnDays) => void
}

/** The days of the week, at least one, and a time of day. */
export function DaysAndTime({ value, onChange }: DaysAndTimeProps) {
  const { t, i18n } = useTranslation('schedules')

  const toggle = (day: number) => {
    const others = value.days.filter((other) => other !== day)
    if (others.length === value.days.length) {
      onChange({ ...value, days: [...others, day] })
      // The last day stays: something else turns it all off.
    } else if (others.length) onChange({ ...value, days: others })
  }

  return (
    <>
      <div
        role="group"
        aria-label={t('automation.startDays')}
        className="grid grid-cols-7 gap-1"
      >
        {WEEK.map((day) => {
          const chosen = value.days.includes(day)
          return (
            <button
              key={day}
              type="button"
              aria-pressed={chosen}
              aria-label={weekdayName(day, i18n.language, 'long')}
              data-testid={`automation-day-${day}`}
              onClick={() => toggle(day)}
              className={`h-8 rounded-md text-xs font-medium max-md:h-10 max-md:text-sm ${
                chosen
                  ? 'bg-primary text-white'
                  : 'bg-field text-fg-label hover:bg-hover hover:text-fg'
              }`}
            >
              {weekdayName(day, i18n.language, 'short')}
            </button>
          )
        })}
      </div>
      <label className="flex items-center justify-between gap-3 text-sm text-fg-body">
        {t('automation.startFrom')}
        <TimeField
          value={value.from}
          onChange={(from) => onChange({ ...value, from })}
          testId="automation-start-from"
          className="!w-20 text-right"
        />
      </label>
    </>
  )
}
