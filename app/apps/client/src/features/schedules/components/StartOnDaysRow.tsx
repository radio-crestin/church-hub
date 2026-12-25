import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { TimeField } from '~/ui/input'
import { SwitchRow } from '~/ui/switch/SwitchRow'
import { weekdayName } from '~/utils/weekdayName'
import type { StartOnDays } from '../types'

const SUNDAY_MORNING: StartOnDays = { days: [0], from: '09:30' }
const WEEK = [1, 2, 3, 4, 5, 6, 0]
/** Picking days or typing the time saves once it settles. */
const SAVE_DELAY_MS = 500

interface StartOnDaysRowProps {
  value: StartOnDays | null
  onChange: (value: StartOnDays | null) => void
}

/** The days of the week and the time from which a presentation starts by itself. */
export function StartOnDaysRow({ value, onChange }: StartOnDaysRowProps) {
  const { t, i18n } = useTranslation('schedules')
  const [draft, setDraft] = useState(value ?? SUNDAY_MORNING)
  const onChangeRef = useRef(onChange)
  onChangeRef.current = onChange

  useEffect(() => {
    if (value) setDraft(value)
  }, [value])

  useEffect(() => {
    if (!value || !draft.from || draft === value) return
    const timer = setTimeout(() => onChangeRef.current(draft), SAVE_DELAY_MS)
    return () => clearTimeout(timer)
  }, [draft, value])

  const toggle = (day: number) =>
    setDraft(({ days, from }) => {
      const others = days.filter((other) => other !== day)
      if (others.length === days.length) return { days: [...days, day], from }
      // The last day stays: the switch is what turns it off.
      return { days: others.length ? others : days, from }
    })

  return (
    <div>
      <SwitchRow
        label={t('automation.startOnDays')}
        description={t('automation.startOnDaysDescription')}
        checked={value !== null}
        onCheckedChange={(on) => onChange(on ? SUNDAY_MORNING : null)}
        testId="automation-start-on-days"
      />
      {value && (
        <div className="space-y-2 pb-2">
          <div
            role="group"
            aria-label={t('automation.startDays')}
            className="grid grid-cols-7 gap-1"
          >
            {WEEK.map((day) => {
              const chosen = draft.days.includes(day)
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
              value={draft.from}
              onChange={(from) => setDraft(({ days }) => ({ days, from }))}
              testId="automation-start-from"
              className="!w-20 text-right"
            />
          </label>
          <p className="text-xs text-fg-hint">
            {t('automation.startOnDaysHere')}
          </p>
        </div>
      )}
    </div>
  )
}
