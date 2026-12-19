import { useTranslation } from 'react-i18next'

import { QuestionCard } from '../conversation/components/QuestionCard'
import { useAnswerQuestion } from '../hooks/useAnswerQuestion'
import type { TerminalInfo } from '../types'

interface WaitingQuestionProps {
  terminal: TerminalInfo
  /** This person may answer (types in sessions). */
  canInput: boolean
}

/** The question a session's agent waits on, as its card outside the chat (the Guide me panel), answered there. */
export function WaitingQuestion({ terminal, canInput }: WaitingQuestionProps) {
  const { t } = useTranslation('mixing')
  const answer = useAnswerQuestion(terminal.id)
  const waiting = terminal.waiting
  if (waiting?.kind !== 'question' || !waiting.question) return null
  return (
    <div className="flex flex-col gap-1" data-testid="mixing-waiting-question">
      <QuestionCard
        key={waiting.requestId}
        item={{
          id: waiting.requestId,
          kind: 'question',
          requestId: waiting.requestId,
          questions: [waiting.question],
          answers: null,
          status: answer.isPending ? 'answered' : 'pending',
        }}
        canInput={canInput && !answer.isPending}
        onAnswer={(request) => {
          if (request.t === 'answer' && 'answers' in request) {
            answer.mutate({
              requestId: request.requestId,
              answers: request.answers,
            })
          }
        }}
      />
      {answer.isError && (
        <p role="alert" className="text-sm text-danger">
          {t('terminals.conversation.answerFailed')}
        </p>
      )}
    </div>
  )
}
