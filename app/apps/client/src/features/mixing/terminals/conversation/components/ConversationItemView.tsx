import { Paperclip } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { AskCard } from './AskCard'
import { Markdown } from './Markdown'
import { PlaybookStepLine } from './PlaybookStepLine'
import { QuestionCard } from './QuestionCard'
import { ToolRow } from './ToolRow'
import { UiItem } from './UiItem'
import type { ConversationItem, ConversationRequest } from '../types'

interface ConversationItemViewProps {
  item: ConversationItem
  canInput: boolean
  isConnected: boolean
  onAnswer: (request: ConversationRequest) => void
  onOpenChanges: () => void
}

const fileName = (path: string) => path.split(/[\\/]/).pop() ?? path

/** One item of a conversation, drawn for its kind. */
export function ConversationItemView({
  item,
  canInput,
  isConnected,
  onAnswer,
  onOpenChanges,
}: ConversationItemViewProps) {
  const { t } = useTranslation('mixing')
  switch (item.kind) {
    case 'user':
      return (
        <div
          data-testid="mixing-conversation-user"
          className="ml-auto max-w-[min(85%,40rem)] rounded-xl bg-field px-3.5 py-2 text-sm whitespace-pre-wrap text-fg"
        >
          {item.text}
          {item.files.length > 0 && (
            <ul className="mt-1.5 flex flex-wrap gap-1.5">
              {item.files.map((path) => (
                <li
                  key={path}
                  className="flex items-center gap-1 rounded-md border border-line px-2 py-0.5 text-xs text-fg-label"
                >
                  <Paperclip size={12} strokeWidth={1.75} aria-hidden />
                  {fileName(path)}
                </li>
              ))}
            </ul>
          )}
        </div>
      )
    case 'text':
      return (
        <div
          data-testid="mixing-conversation-text"
          className="max-w-[min(100%,48rem)] text-sm leading-6 text-fg-body"
        >
          <Markdown text={item.text} />
        </div>
      )
    case 'thinking':
      return (
        <details className="max-w-[min(100%,48rem)] text-sm text-fg-hint">
          <summary className="flex min-h-9 cursor-pointer items-center rounded-md focus:outline-none focus-visible:ring-1 focus-visible:ring-focus max-md:min-h-11">
            {t('terminals.conversation.thinking')}
          </summary>
          <div className="border-l-2 border-line pl-3 whitespace-pre-wrap">
            {item.text}
          </div>
        </details>
      )
    case 'tool':
      return <ToolRow item={item} onOpenChanges={onOpenChanges} />
    case 'ask':
      return (
        <AskCard
          item={item}
          canInput={canInput}
          isConnected={isConnected}
          onAnswer={onAnswer}
        />
      )
    case 'question':
      return (
        <QuestionCard
          item={item}
          canInput={canInput}
          isConnected={isConnected}
          onAnswer={onAnswer}
        />
      )
    case 'ui':
      return <UiItem item={item} />
    case 'playbook':
      return <PlaybookStepLine item={item} />
    case 'end':
      return (
        <p
          data-testid="mixing-conversation-end"
          data-ok={item.ok}
          className="text-xs text-fg-hint"
        >
          {item.ok
            ? t('terminals.conversation.done', { count: item.seconds })
            : item.error ||
              t(
                `terminals.conversation.endErrors.${item.errorKey ?? 'stopped'}`,
              )}
        </p>
      )
    case 'notice':
      return (
        <p
          data-testid="mixing-conversation-notice"
          className="max-w-[min(100%,48rem)] rounded-lg bg-field px-3 py-2 text-sm whitespace-pre-wrap text-fg-label"
        >
          {item.key
            ? t(`terminals.conversation.notices.${item.key}`, item.values)
            : item.text}
        </p>
      )
  }
}
