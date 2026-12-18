import { useTranslation } from 'react-i18next'

import { SettingsSubpage } from '~/features/settings'
import { ConnectAgentsSection } from '../../agents/components/connect/ConnectAgentsSection'
import { AgentPermissionsSection } from '../../agents/components/permissions/AgentPermissionsSection'

/** Settings › Mixing › AI agents: connecting Claude Code, Codex or Claude Desktop, and what they may do. */
export function AgentsSettingsPage() {
  const { t } = useTranslation('mixing')
  return (
    <SettingsSubpage
      title={t('settingsPages.rail.agents')}
      description={t('settingsPages.agents.description')}
      testId="mixing-settings-agents"
    >
      <ConnectAgentsSection />
      <AgentPermissionsSection />
    </SettingsSubpage>
  )
}
