import { ChevronRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { AgentSnippet } from './AgentSnippet'
import { AgentStateLine } from './AgentStateLine'
import { CopyButton } from './CopyButton'
import { useConnectAgent } from '../../hooks/useConnectAgent'
import type { AgentClient, AgentConnection, AgentStatus } from '../../types'
import { agentSnippet } from '../../utils/agentSnippet'

interface AgentRowProps {
  agent: AgentClient
  status: AgentStatus | undefined
  canConnect: boolean
  connection: AgentConnection | undefined
}

/**
 * One agent: its state, Connect for Claude Code and Codex (Church Hub runs
 * their own `mcp add`) or Copy for Claude Desktop, and its setup to read
 * and copy by hand.
 */
export function AgentRow({
  agent,
  status,
  canConnect,
  connection,
}: AgentRowProps) {
  const { t } = useTranslation('mixing')
  const connect = useConnectAgent()
  const name = t(`agents.connect.clients.${agent}`)
  const isCli = agent !== 'claude-desktop'

  return (
    <li
      data-testid={`mixing-agent-${agent}`}
      className="border-t border-line py-3 first:border-t-0 first:pt-0"
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="min-w-0 flex-1 basis-48">
          <p className="text-sm font-medium text-fg">{name}</p>
          <AgentStateLine status={status} />
        </div>
        {!isCli && connection && (
          <CopyButton
            text={agentSnippet(agent, connection)}
            testId={`mixing-agent-${agent}-copy-setup`}
          />
        )}
        {isCli && (
          <Button
            variant={status?.connected ? 'secondary' : 'primary'}
            size="sm"
            disabled={!canConnect || !status?.installed || connect.isPending}
            onClick={() => connect.mutate(agent)}
            data-testid={`mixing-agent-${agent}-connect`}
            className="max-md:h-11"
          >
            {connect.isPending
              ? t('agents.connect.connecting')
              : status?.connected
                ? t('agents.connect.connectAgain')
                : t('agents.connect.connect')}
          </Button>
        )}
      </div>
      {connect.isError && (
        <p
          role="alert"
          data-testid={`mixing-agent-${agent}-error`}
          className="mt-2 break-words text-sm text-fg-label"
        >
          {t('agents.connect.connectFailed', {
            agent: name,
            detail: connect.error.message,
          })}
        </p>
      )}
      {connection && (
        <details className="group mt-1">
          <summary
            data-testid={`mixing-agent-${agent}-by-hand`}
            className="-ml-1 flex min-h-8 w-fit cursor-pointer list-none items-center gap-1 rounded-lg px-1 text-sm text-fg-label hover:text-fg focus:outline-none focus-visible:ring-1 focus-visible:ring-focus max-md:min-h-11 [&::-webkit-details-marker]:hidden"
          >
            <ChevronRight
              aria-hidden="true"
              strokeWidth={1.75}
              className="h-3.5 w-3.5 transition-transform group-open:rotate-90"
            />
            {t('agents.connect.byHand')}
          </summary>
          <AgentSnippet agent={agent} connection={connection} />
        </details>
      )}
    </li>
  )
}
