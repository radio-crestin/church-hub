import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import type { ConversationItem, ConversationRequest } from '../types'

type QuestionItem = Extract<ConversationItem, { kind: 'question' }>

interface QuestionCardProps {
  item: QuestionItem
  canInput: boolean
  onAnswer: (request: ConversationRequest) => void
}

/**
 * The agent's questions (Claude Code's AskUserQuestion), each with its
 * choices as buttons, one or several; Answer sends them all. Once
 * answered, the choices made.
 */
export function QuestionCard({ item, canInput, onAnswer }: QuestionCardProps) {
  const { t } = useTranslation('mixing')
  const [chosen, setChosen] = useState<Record<string, string[]>>({})
  const pending = item.status === 'pending' && canInput
  const complete = item.questions.every(
    (question) => (chosen[question.question] ?? []).length > 0,
  )

  const choose = (question: string, label: string, multi: boolean) =>
    setChosen((current) => {
      const now = current[question] ?? []
      const next = multi
        ? now.includes(label)
          ? now.filter((each) => each !== label)
          : [...now, label]
        : [label]
      return { ...current, [question]: next }
    })

  return (
    <div
      data-testid="mixing-conversation-question"
      data-status={item.status}
      className={`flex max-w-[min(100%,48rem)] flex-col gap-4 rounded-lg border p-3 ${pending ? 'border-primary' : 'border-line'}`}
    >
      {item.questions.map((question) => (
        <fieldset key={question.question} className="flex flex-col gap-2">
          <legend className="mb-2 text-sm text-fg">
            {question.header && (
              <span className="mr-2 text-xs font-medium text-fg-hint">
                {question.header}
              </span>
            )}
            {question.question}
          </legend>
          {question.options.map((option) => {
            const on =
              (chosen[question.question] ?? []).includes(option.label) ||
              (item.answers?.[question.question] ?? '')
                .split(', ')
                .includes(option.label)
            return (
              <button
                key={option.label}
                type="button"
                aria-pressed={on}
                disabled={!pending}
                onClick={() =>
                  choose(question.question, option.label, question.multiSelect)
                }
                className={`flex min-h-11 flex-col items-start rounded-lg border px-3 py-2 text-left text-sm focus:outline-none focus-visible:ring-1 focus-visible:ring-focus disabled:cursor-default md:min-h-9 ${
                  on
                    ? 'border-primary bg-selected text-fg'
                    : 'border-line text-fg-body hover:bg-hover'
                }`}
              >
                <span className="font-medium">{option.label}</span>
                {option.description && (
                  <span className="text-xs text-fg-hint">
                    {option.description}
                  </span>
                )}
              </button>
            )
          })}
        </fieldset>
      ))}
      {pending ? (
        <Button
          size="sm"
          className="w-fit max-md:h-11"
          disabled={!complete}
          data-testid="mixing-conversation-answer"
          onClick={() =>
            onAnswer({
              t: 'answer',
              requestId: item.requestId,
              answers: Object.fromEntries(
                Object.entries(chosen).map(([question, labels]) => [
                  question,
                  labels.join(', '),
                ]),
              ),
            })
          }
        >
          {t('terminals.conversation.answer')}
        </Button>
      ) : (
        item.status === 'cancelled' && (
          <p className="text-xs text-fg-hint">
            {t('terminals.conversation.askStatus.cancelled')}
          </p>
        )
      )}
    </div>
  )
}
