import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { CopyButton } from './CopyButton'
import { SetupCard } from '../../../components/setup/SetupCard'
import { useAgentConnection } from '../../hooks/useAgentConnection'
import type { AgentClient } from '../../types'
import { agentSnippet } from '../../utils/agentSnippet'
import { maskToken } from '../../utils/maskToken'
import { SegmentedTabs } from '../SegmentedTabs'

const CLIENTS: AgentClient[] = ['claude-code', 'claude-desktop', 'codex']

interface ConnectAgentCardProps {
  canSetup: boolean
}

/**
 * Setup › Connect an agent: the setup snippet for Claude Code, Claude
 * Desktop or Codex, copied with the agent token (shown masked).
 */
export function ConnectAgentCard({ canSetup }: ConnectAgentCardProps) {
  const { t } = useTranslation('mixing')
  const [client, setClient] = useState<AgentClient>('claude-code')
  const { connection, rotate } = useAgentConnection(canSetup)
  const data = connection.data

  return (
    <SetupCard
      title={t('agents.connect.title')}
      description={t('agents.connect.description')}
      testId="mixing-connect-agent"
    >
      {!canSetup ? (
        <p className="text-sm text-fg-hint">{t('agents.connect.locked')}</p>
      ) : (
        <div className="flex flex-col gap-3">
          <SegmentedTabs
            label={t('agents.connect.client')}
            options={CLIENTS}
            value={client}
            onChange={setClient}
            optionLabel={(option) => t(`agents.connect.clients.${option}`)}
            testId="mixing-connect-agent"
          />
          <p className="text-sm text-fg-hint">
            {t(`agents.connect.where.${client}`)}
          </p>
          {data && (
            <>
              <pre
                data-testid="mixing-connect-agent-snippet"
                className="whitespace-pre-wrap break-all rounded-lg border border-line bg-field p-3 font-mono text-xs leading-relaxed text-fg"
              >
                {agentSnippet(client, data, maskToken(data.token))}
              </pre>
              {client !== 'claude-code' && data.stdio.temporary && (
                <p
                  className="text-sm text-fg-hint"
                  data-testid="mixing-connect-agent-temporary"
                >
                  {t('agents.connect.temporaryPath')}
                </p>
              )}
              <div className="flex flex-wrap items-center gap-2">
                <CopyButton
                  text={agentSnippet(client, data)}
                  testId="mixing-connect-agent-copy"
                />
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => rotate.mutate()}
                  disabled={rotate.isPending}
                  data-testid="mixing-connect-agent-rotate"
                  className="max-md:h-11"
                >
                  {t('agents.connect.rotate')}
                </Button>
                <span className="text-sm text-fg-hint">
                  {rotate.isSuccess
                    ? t('agents.connect.rotated')
                    : t('agents.connect.tokenHint')}
                </span>
              </div>
            </>
          )}
          {connection.isError && (
            <p className="text-sm text-fg-hint">{t('agents.connect.failed')}</p>
          )}
        </div>
      )}
    </SetupCard>
  )
}
