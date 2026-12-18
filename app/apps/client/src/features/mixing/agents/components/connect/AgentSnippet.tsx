import { useTranslation } from 'react-i18next'

import { CopyButton } from './CopyButton'
import type { AgentClient, AgentConnection } from '../../types'
import { agentSnippet } from '../../utils/agentSnippet'
import { maskToken } from '../../utils/maskToken'

interface AgentSnippetProps {
  agent: AgentClient
  connection: AgentConnection
}

/**
 * An agent's setup to copy by hand, in its own format, the token masked on
 * screen and whole in what is copied.
 */
export function AgentSnippet({ agent, connection }: AgentSnippetProps) {
  const { t } = useTranslation('mixing')
  return (
    <div className="flex flex-col gap-2 pt-2">
      <p className="text-sm text-fg-hint">
        {t(`agents.connect.where.${agent}`)}
      </p>
      <pre
        data-testid={`mixing-agent-${agent}-snippet`}
        className="whitespace-pre-wrap break-all rounded-lg border border-line bg-field p-3 font-mono text-xs leading-relaxed text-fg"
      >
        {agentSnippet(agent, connection, maskToken(connection.token))}
      </pre>
      {agent !== 'claude-code' && connection.stdio.temporary && (
        <p
          className="text-sm text-fg-hint"
          data-testid="mixing-connect-agent-temporary"
        >
          {t('agents.connect.temporaryPath')}
        </p>
      )}
      <div>
        <CopyButton
          text={agentSnippet(agent, connection)}
          testId={`mixing-agent-${agent}-copy`}
        />
      </div>
    </div>
  )
}
