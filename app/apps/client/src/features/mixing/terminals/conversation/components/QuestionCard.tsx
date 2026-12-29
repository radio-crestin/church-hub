import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { MixerTag } from '../../../mixers/components/MixerTag'
import { QuestionUi } from '../../../question-ui/components/QuestionUi'
import type { UiAnswer } from '../../../question-ui/types'
import { initialUiAnswer } from '../../../question-ui/utils/initialUiAnswer'
import type { ConversationItem, ConversationRequest } from '../types'

type QuestionItem = Extract<ConversationItem, { kind: 'question' }>

interface QuestionCardProps {
  item: QuestionItem
  canInput: boolean
  /** An answer can leave now: not while the session (re)connects. */
  isConnected?: boolean
  onAnswer: (request: ConversationRequest) => void
}

/**
 * The agent's questions (Claude Code's AskUserQuestion, or one asked with
 * ask_user, with the playbook step and mixer it is about), each with its
 * choices as buttons, one or several, its component (a mic placement, a
 * slider, the agent's own…) and a box for the person's own answer; Answer
 * sends them all: what they typed, else the component's answer and the
 * choices. Once answered, the answers given.
 */
export function QuestionCard({
  item,
  canInput,
  isConnected = true,
  onAnswer,
}: QuestionCardProps) {
  const { t } = useTranslation('mixing')
  const { t: tUi } = useTranslation('questionUi')
  const [chosen, setChosen] = useState<Record<string, string[]>>({})
  const [typed, setTyped] = useState<Record<string, string>>({})
  const [given, setGiven] = useState<Record<string, UiAnswer>>(() =>
    Object.fromEntries(
      item.questions.map((question) => [
        question.question,
        initialUiAnswer(question.ui, tUi),
      ]),
    ),
  )
  const pending = item.status === 'pending' && canInput
  const answerOf = (question: string) =>
    typed[question]?.trim() ||
    [given[question], (chosen[question] ?? []).join(', ')]
      .filter(Boolean)
      .join('; ')
  const complete = item.questions.every((question) =>
    Boolean(answerOf(question.question)),
  )
  const labels = new Set(
    item.questions.flatMap((question) =>
      question.options.map((option) => option.label),
    ),
  )
  const context = item.context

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
      {context?.playbookTitle && (
        <p
          data-testid="mixing-conversation-question-context"
          className="flex flex-wrap items-center gap-2 text-xs text-fg-hint"
        >
          {context.step && context.stepTitle
            ? t('terminals.conversation.context', {
                playbook: context.playbookTitle,
                step: context.step,
                title: context.stepTitle,
              })
            : context.playbookTitle}
          {context.mixer && <MixerTag kind={context.mixer} />}
        </p>
      )}
      {!context?.playbookTitle && context?.mixer && (
        <MixerTag kind={context.mixer} />
      )}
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
          {question.ui && (
            <QuestionUi
              ui={question.ui}
              disabled={!pending}
              answer={given[question.question] ?? null}
              onAnswer={(answer) =>
                setGiven((current) => ({
                  ...current,
                  [question.question]: answer,
                }))
              }
            />
          )}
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
          {pending && (
            <input
              type="text"
              value={typed[question.question] ?? ''}
              onChange={(event) =>
                setTyped((current) => ({
                  ...current,
                  [question.question]: event.target.value,
                }))
              }
              placeholder={t('terminals.conversation.ownAnswer')}
              aria-label={t('terminals.conversation.ownAnswerLabel')}
              data-testid="mixing-conversation-own-answer"
              className="h-11 rounded-lg bg-field px-3 text-sm text-fg placeholder:text-fg-hint focus:outline-none focus-visible:ring-1 focus-visible:ring-focus md:h-9"
            />
          )}
          {!pending &&
            item.answers?.[question.question] &&
            !(item.answers[question.question] ?? '')
              .split(', ')
              .every((part) => labels.has(part)) && (
              <p className="text-sm text-fg-label">
                {item.answers[question.question]}
              </p>
            )}
        </fieldset>
      ))}
      {pending ? (
        <Button
          size="sm"
          className="w-fit max-md:h-11"
          disabled={!complete || !isConnected}
          data-testid="mixing-conversation-answer"
          onClick={() =>
            onAnswer({
              t: 'answer',
              requestId: item.requestId,
              answers: Object.fromEntries(
                item.questions.map((question) => [
                  question.question,
                  answerOf(question.question),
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
