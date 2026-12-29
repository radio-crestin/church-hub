import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import type { ConversationItem, ConversationRequest } from '../types'
import { toolName } from '../utils/toolName'

type AskItem = Extract<ConversationItem, { kind: 'ask' }>

interface AskCardProps {
  item: AskItem
  canInput: boolean
  /** An answer can leave now: not while the session (re)connects. */
  isConnected: boolean
  onAnswer: (request: ConversationRequest) => void
}

/**
 * The agent asks before it runs a tool (its permission mode, Settings ›
 * Mixing › AI agents): what it wants to run, and Allow, Allow always (when
 * it suggests a rule) or Deny. Once answered, what was chosen.
 */
export function AskCard({
  item,
  canInput,
  isConnected,
  onAnswer,
}: AskCardProps) {
  const { t } = useTranslation('mixing')
  const name = toolName(item.name)
  const pending = item.status === 'pending'
  const answer = (allow: boolean, always = false) =>
    onAnswer({ t: 'answer', requestId: item.requestId, allow, always })
  return (
    <div
      data-testid="mixing-conversation-ask"
      data-status={item.status}
      className={`max-w-[min(100%,48rem)] rounded-lg border p-3 ${pending ? 'border-primary' : 'border-line'}`}
    >
      <p className="text-sm text-fg">
        {t('terminals.conversation.ask', {
          tool: name.mixing
            ? t('terminals.conversation.mixingTool', { tool: name.tool })
            : name.tool,
        })}
      </p>
      {item.detail && (
        <pre className="mt-2 max-h-48 overflow-auto rounded-md bg-field px-2.5 py-1.5 font-mono text-xs leading-5 whitespace-pre-wrap text-fg-body">
          {item.detail}
        </pre>
      )}
      {pending && canInput ? (
        <div className="mt-3 flex flex-wrap gap-2">
          <Button
            size="sm"
            className="max-md:h-11"
            disabled={!isConnected}
            onClick={() => answer(true)}
            data-testid="mixing-conversation-allow"
          >
            {t('terminals.conversation.allow')}
          </Button>
          {item.canAlways && (
            <Button
              size="sm"
              variant="outline"
              className="max-md:h-11"
              disabled={!isConnected}
              onClick={() => answer(true, true)}
              data-testid="mixing-conversation-allow-always"
            >
              {t('terminals.conversation.allowAlways')}
            </Button>
          )}
          <Button
            size="sm"
            variant="outline"
            className="max-md:h-11"
            disabled={!isConnected}
            onClick={() => answer(false)}
            data-testid="mixing-conversation-deny"
          >
            {t('terminals.conversation.deny')}
          </Button>
        </div>
      ) : (
        <p className="mt-2 text-xs text-fg-hint">
          {t(`terminals.conversation.askStatus.${item.status}`)}
        </p>
      )}
    </div>
  )
}
