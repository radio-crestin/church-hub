import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { SwitchRow } from '~/ui/switch/SwitchRow'
import { DaysAndTime } from './DaysAndTime'
import type { StartOnDays } from '../types'

const SUNDAY_MORNING: StartOnDays = { days: [0], from: '09:30' }
/** Picking days or typing the time saves once it settles. */
const SAVE_DELAY_MS = 500

interface StartOnDaysRowProps {
  value: StartOnDays | null
  onChange: (value: StartOnDays | null) => void
}

/** The days of the week and the time from which a presentation starts by itself. */
export function StartOnDaysRow({ value, onChange }: StartOnDaysRowProps) {
  const { t } = useTranslation('schedules')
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
          <DaysAndTime value={draft} onChange={pick} />
          <p className="text-xs text-fg-hint">
            {t('automation.startOnDaysHere')}
          </p>
        </div>
      )}
    </div>
  )
}
