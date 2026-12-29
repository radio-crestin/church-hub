import { useTranslation } from 'react-i18next'

import { SettingsSection } from '~/features/settings/components/SettingsSection'
import { useAgentThinking } from '../../hooks/useAgentThinking'
import { useThinkingOptions } from '../../hooks/useThinkingOptions'
import type { ThinkingAgent } from '../../thinkingLevels'
import { AgentChoiceRow } from '../AgentChoiceRow'

const AGENTS: readonly ThinkingAgent[] = ['claude-code', 'codex']

/** Settings › Mixing › AI agents › How much agents think: what a new Claude Code and Codex start with. */
export function AgentThinkingSection() {
  const { t } = useTranslation('mixing')
  const { levels, change } = useAgentThinking()
  const optionsOf = useThinkingOptions()
  const data = levels.data
  return (
    <SettingsSection
      title={t('agents.thinking.title')}
      description={t('agents.thinking.description')}
      testId="mixing-agent-thinking"
    >
      {data && !data.canChange && (
        <p className="mb-3 text-sm text-fg-hint">
          {t('agents.permissions.adminOnly')}
        </p>
      )}
      {data &&
        AGENTS.map((agent) => (
          <AgentChoiceRow
            key={agent}
            id={`mixing-thinking-${agent}`}
            name={t(`agents.connect.clients.${agent}`)}
            options={optionsOf(agent)}
            value={data[agent]}
            disabled={!data.canChange || change.isPending}
            onChange={(level) => change.mutate({ [agent]: level })}
          />
        ))}
      {(levels.isError || change.isError) && (
        <p className="mt-2 text-sm text-fg-hint">
          {t(
            levels.isError
              ? 'agents.permissions.loadFailed'
              : 'agents.thinking.failed',
          )}
        </p>
      )}
    </SettingsSection>
  )
}
