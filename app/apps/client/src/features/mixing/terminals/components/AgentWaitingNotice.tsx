import { useLocation, useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'

import { usePermissions } from '~/provider/permissions-provider'
import { Button } from '~/ui/button'
import { MixerTag } from '../../mixers/components/MixerTag'
import { TERMINAL_VIEW_PERMISSIONS } from '../constants'
import { useSelectedTerminal } from '../hooks/useSelectedTerminal'
import { useTerminals } from '../hooks/useTerminals'
import { openTerminal } from '../openTerminal'

/**
 * An agent waits on the person (a question it asked, a permission it
 * needs): a notice in the corner on any page, with Answer to open its chat,
 * until it is answered. Later hides it until the agent asks something else;
 * the chat showing it already needs no notice.
 */
export function AgentWaitingNotice() {
  const { t } = useTranslation('mixing')
  const { hasAnyPermission } = usePermissions()
  const canWatch = hasAnyPermission(TERMINAL_VIEW_PERMISSIONS)
  const list = useTerminals(canWatch)
  const navigate = useNavigate()
  const [later, setLater] = useState<string[]>([])
  const onAgents = useLocation({
    select: ({ pathname, search }) =>
      pathname === '/mixing' && (search as { view?: string }).view === 'agents',
  })
  const shown = useSelectedTerminal()
  const terminal = (list.data?.terminals ?? [])
    .filter(
      (candidate) =>
        candidate.running &&
        candidate.waiting &&
        !later.includes(candidate.waiting.requestId) &&
        !(onAgents && candidate.id === shown),
    )
    .at(-1)
  const waiting = terminal?.waiting
  if (!terminal || !waiting) return null
  const context = waiting.context
  return createPortal(
    <div
      role="status"
      data-testid="mixing-agent-waiting"
      className="fixed top-4 right-4 z-[9999] flex w-[24rem] max-w-[calc(100vw-2rem)] flex-col gap-3 rounded-[10px] border border-line bg-panel p-4 shadow-popover"
    >
      <div className="flex flex-col gap-1">
        <p className="text-sm font-medium text-fg">
          {waiting.kind === 'question'
            ? t('terminals.waiting.question', { agent: terminal.label })
            : t('terminals.waiting.ask', {
                agent: terminal.label,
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
          onClick={() => {
            openTerminal(terminal.id)
            void navigate({ to: '/mixing', search: { view: 'agents' } })
          }}
        >
          {t('terminals.waiting.answer')}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="max-md:h-11"
          onClick={() => setLater((now) => [...now, waiting.requestId])}
        >
          {t('terminals.waiting.later')}
        </Button>
      </div>
    </div>,
    document.body,
  )
}
