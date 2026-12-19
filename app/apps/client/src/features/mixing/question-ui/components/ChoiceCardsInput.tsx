import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import type { ChoiceCardsUi, UiAnswer } from '../types'

interface ChoiceCardsInputProps {
  ui: ChoiceCardsUi
  disabled: boolean
  onAnswer: (answer: UiAnswer) => void
}

/** Bigger options than a question's: each with its details, the recommended one marked; the answer is the chosen labels. */
export function ChoiceCardsInput({
  ui,
  disabled,
  onAnswer,
}: ChoiceCardsInputProps) {
  const { t } = useTranslation('questionUi')
  const [chosen, setChosen] = useState<string[]>([])

  const choose = (label: string) => {
    const next = ui.multiSelect
      ? chosen.includes(label)
        ? chosen.filter((each) => each !== label)
        : [...chosen, label]
      : [label]
    setChosen(next)
    onAnswer(next.length ? next.join(', ') : null)
  }

  return (
    <div
      data-testid="question-ui-choice-cards"
      className="grid gap-2 sm:grid-cols-2"
    >
      {ui.cards.map((card) => {
        const on = chosen.includes(card.label)
        return (
          <button
            key={card.label}
            type="button"
            aria-pressed={on}
            disabled={disabled}
            onClick={() => choose(card.label)}
            className={`flex min-h-11 flex-col items-start gap-1 rounded-lg border p-3 text-left focus:outline-none focus-visible:ring-1 focus-visible:ring-focus disabled:cursor-default ${
              on
                ? 'border-primary bg-selected'
                : 'border-line hover:bg-hover'
            }`}
          >
            <span className="flex flex-wrap items-center gap-2 text-sm font-medium text-fg">
              {card.label}
              {card.recommended && (
                <span className="rounded border border-line px-1.5 text-xs font-normal text-fg-label">
                  {t('choice.recommended')}
                </span>
              )}
            </span>
            {card.description && (
              <span className="text-xs text-fg-label">{card.description}</span>
            )}
            {card.details && card.details.length > 0 && (
              <ul className="list-disc pl-4 text-xs text-fg-hint">
                {card.details.map((detail) => (
                  <li key={detail}>{detail}</li>
                ))}
              </ul>
            )}
          </button>
        )
      })}
    </div>
  )
}
