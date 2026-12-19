import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import type { ChecklistUi, UiAnswer } from '../types'
import { checklistAnswer } from '../utils/checklistAnswer'

interface ChecklistInputProps {
  ui: ChecklistUi
  disabled: boolean
  onAnswer: (answer: UiAnswer) => void
}

/** Steps the person ticks off, each a finger tall; the answer says which are done. */
export function ChecklistInput({
  ui,
  disabled,
  onAnswer,
}: ChecklistInputProps) {
  const { t } = useTranslation('questionUi')
  const [checked, setChecked] = useState(() =>
    ui.items.map((item) => item.checked),
  )

  const toggle = (index: number) => {
    const next = checked.map((on, i) => (i === index ? !on : on))
    setChecked(next)
    onAnswer(checklistAnswer(ui, next, t))
  }

  return (
    <ul data-testid="question-ui-checklist" className="flex flex-col">
      {ui.items.map((item, index) => (
        <li key={item.label}>
          <label
            className={`flex min-h-11 items-start gap-3 rounded-lg px-2 py-2.5 ${disabled ? '' : 'cursor-pointer hover:bg-hover'}`}
          >
            <input
              type="checkbox"
              checked={checked[index] ?? false}
              disabled={disabled}
              onChange={() => toggle(index)}
              className="mt-0.5 size-4 shrink-0 rounded accent-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            />
            <span className="flex flex-col">
              <span
                className={`text-sm ${checked[index] ? 'text-fg-label' : 'text-fg'}`}
              >
                {item.label}
              </span>
              {item.detail && (
                <span className="text-xs text-fg-hint">{item.detail}</span>
              )}
            </span>
          </label>
        </li>
      ))}
    </ul>
  )
}
