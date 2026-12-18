import { useTranslation } from 'react-i18next'

import { SettingsSection } from '~/features/settings/components/SettingsSection'
import { AgentRow } from './AgentRow'
import { AgentTokenRow } from './AgentTokenRow'
import { useAgentConnection } from '../../hooks/useAgentConnection'
import { useAgentStatus } from '../../hooks/useAgentStatus'
import type { AgentClient } from '../../types'

const AGENTS: AgentClient[] = ['claude-code', 'codex', 'claude-desktop']

/**
 * Settings › Mixing › AI agents › Connect an agent: Claude Code, Codex and
 * Claude Desktop, each with its state, and the agent token they share.
 */
export function ConnectAgentsSection() {
  const { t } = useTranslation('mixing')
  const status = useAgentStatus()
  const { connection, rotate } = useAgentConnection(true)
  const canConnect = status.data?.canConnect ?? false

  return (
    <SettingsSection
      title={t('agents.connect.title')}
      description={t('agents.connect.description')}
      testId="mixing-connect-agent"
    >
      {status.data && !canConnect && (
        <p
          data-testid="mixing-connect-agent-admin-only"
          className="mb-3 text-sm text-fg-hint"
        >
          {t('agents.connect.adminOnly')}
        </p>
      )}
      <ul className="flex flex-col">
        {AGENTS.map((agent) => (
          <AgentRow
            key={agent}
            agent={agent}
            status={status.data?.agents.find((each) => each.id === agent)}
            canConnect={canConnect}
            connection={connection.data}
          />
        ))}
      </ul>
      {connection.data && (
        <AgentTokenRow
          onRotate={() => rotate.mutate()}
          isRotating={rotate.isPending}
          rotated={rotate.isSuccess}
        />
      )}
      {(connection.isError || status.isError) && (
        <p className="mt-2 text-sm text-fg-hint">
          {t('agents.connect.failed')}
        </p>
      )}
    </SettingsSection>
  )
}
