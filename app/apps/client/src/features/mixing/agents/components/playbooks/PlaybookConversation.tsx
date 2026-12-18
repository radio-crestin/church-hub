import { useNavigate } from '@tanstack/react-router'
import { ChevronLeft } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { useMixingPanes } from '../../../hooks/useMixingPanes'
import { ConversationPane } from '../../../terminals/conversation/components/ConversationPane'
import { useTerminalActions } from '../../../terminals/hooks/useTerminalActions'
import { openTerminal } from '../../../terminals/openTerminal'
import type { TerminalInfo } from '../../../terminals/types'

interface PlaybookConversationProps {
  terminal: TerminalInfo
  /** This device may restart and close sessions. */
  canRun: boolean
  /** Back to the Sunday's playbooks; the session goes on. */
  onBack: () => void
}

/**
 * The agent pane's chat with the session running a playbook: its checklist
 * pinned on top, each step it finishes and each question it asks in line,
 * and the box to answer in. A session switched to its terminal opens in
 * the Agents view instead.
 */
export function PlaybookConversation({
  terminal,
  canRun,
  onBack,
}: PlaybookConversationProps) {
  const { t } = useTranslation('mixing')
  const navigate = useNavigate()
  const { restart, close } = useTerminalActions()
  const { toggle } = useMixingPanes()
  return (
    <div
      data-testid="mixing-sunday-chat"
      data-terminal-id={terminal.id}
      className="flex min-h-[26rem] flex-1 flex-col overflow-hidden rounded-lg border border-line"
    >
      <div className="flex h-9 shrink-0 items-center gap-2 border-b border-line pr-3 pl-1">
        <button
          type="button"
          onClick={onBack}
          data-testid="mixing-sunday-chat-back"
          className="flex h-7 items-center gap-1 rounded-md px-1.5 text-sm text-fg-label hover:bg-hover hover:text-fg focus:outline-none focus-visible:ring-1 focus-visible:ring-focus max-md:h-11"
        >
          <ChevronLeft aria-hidden="true" strokeWidth={1.75} size={14} />
          {t('agents.playbooks.sunday.all')}
        </button>
        <span className="ml-auto min-w-0 truncate text-xs text-fg-hint">
          {terminal.label}
        </span>
      </div>
      {terminal.mode === 'conversation' ? (
        <ConversationPane
          terminal={terminal}
          canRun={canRun}
          onRestart={() => restart.mutate(terminal.id)}
          onClose={() => close.mutate(terminal.id)}
          onOpenChanges={() => toggle('changes', true)}
        />
      ) : (
        <div className="flex flex-col items-start gap-2 p-3">
          <p className="text-sm text-fg-hint">
            {t('agents.playbooks.sunday.inTerminal')}
          </p>
          <Button
            size="sm"
            variant="secondary"
            className="max-md:h-11"
            onClick={() => {
              openTerminal(terminal.id)
              void navigate({ to: '/mixing', search: { view: 'agents' } })
            }}
          >
            {t('agents.playbooks.openChat')}
          </Button>
        </div>
      )}
    </div>
  )
}
