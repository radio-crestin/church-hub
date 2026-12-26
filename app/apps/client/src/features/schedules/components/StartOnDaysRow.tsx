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
  /** What was picked here and is not on its way to be saved yet. */
  const unsaved = useRef<StartOnDays | null>(null)

  // Picking goes on while an earlier save answers: that answer is older.
  useEffect(() => {
    if (value && !unsaved.current) setDraft(value)
  }, [value])

  const save = () => {
    const picked = unsaved.current
    unsaved.current = null
    if (picked?.from) onChangeRef.current(picked)
  }
  const saveRef = useRef(save)
  saveRef.current = save

  useEffect(() => {
    if (draft !== unsaved.current) return
    const timer = setTimeout(() => saveRef.current(), SAVE_DELAY_MS)
    return () => clearTimeout(timer)
  }, [draft])

  // Closed before it settled: saved all the same.
  useEffect(() => () => saveRef.current(), [])

  const pick = (next: StartOnDays) => {
    unsaved.current = next
    setDraft(next)
  }

  const toggle = (day: number) => {
    const others = draft.days.filter((other) => other !== day)
    if (others.length === draft.days.length) {
      pick({ ...draft, days: [...others, day] })
      // The last day stays: the switch is what turns it off.
    } else if (others.length) pick({ ...draft, days: others })
  }

  return (
    <div>
      <SwitchRow
        label={t('automation.startOnDays')}
        description={t('automation.startOnDaysDescription')}
        checked={value !== null}
        onCheckedChange={(on) => {
          unsaved.current = null
          onChange(on ? SUNDAY_MORNING : null)
        }}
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
              onChange={(from) => pick({ ...draft, from })}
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
