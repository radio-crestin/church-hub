import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { MixerTag } from '../../mixers/components/MixerTag'
import type { WaitingPrompt } from '../types'

interface AgentWaitingCardProps {
  /** The agent's name. */
  agent: string
  waiting: WaitingPrompt
  onAnswer: () => void
  onLater: () => void
}

/** What an agent waits for, in the corner: Answer opens its chat, Later hides it. */
export function AgentWaitingCard({
  agent,
  waiting,
  onAnswer,
  onLater,
}: AgentWaitingCardProps) {
  const { t } = useTranslation('mixing')
  const context = waiting.context
  return (
    <div
      role="status"
      data-testid="mixing-agent-waiting"
      className="fixed top-4 right-4 z-[9999] flex w-[24rem] max-w-[calc(100vw-2rem)] flex-col gap-3 rounded-[10px] border border-line bg-panel p-4 shadow-popover"
    >
      <div className="flex flex-col gap-1">
        <p className="text-sm font-medium text-fg">
          {waiting.kind === 'question'
            ? t('terminals.waiting.question', { agent })
            : t('terminals.waiting.ask', {
                agent,
                tool: waiting.text,
              })}
        </p>
        {context?.playbookTitle && (
          <p className="flex flex-wrap items-center gap-2 text-xs text-fg-hint">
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
        {waiting.kind === 'question' && (
          <p className="line-clamp-3 text-sm text-fg-body">{waiting.text}</p>
        )}
      </div>
      <div className="flex gap-2">
        <Button
          size="sm"
          className="max-md:h-11"
          data-testid="mixing-agent-waiting-answer"
          onClick={onAnswer}
        >
          {t('terminals.waiting.answer')}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="max-md:h-11"
          onClick={onLater}
        >
          {t('terminals.waiting.later')}
        </Button>
      </div>
    </div>
  )
}
