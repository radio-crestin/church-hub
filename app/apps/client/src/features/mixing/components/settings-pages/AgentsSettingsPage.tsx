import { useTranslation } from 'react-i18next'

import { SettingsSubpage } from '~/features/settings'
import { ConnectAgentsSection } from '../../agents/components/connect/ConnectAgentsSection'
import { AgentPermissionsSection } from '../../agents/components/permissions/AgentPermissionsSection'
import { TerminalAccessSection } from '../../terminals/components/TerminalAccessSection'

/** Settings › Mixing › AI agents: connecting Claude Code, Codex or Claude Desktop, what they may do, and who reaches their terminals. */
export function AgentsSettingsPage() {
  const { t } = useTranslation('mixing')
  return (
    <SettingsSubpage
      title={t('settingsPages.rail.agents')}
      testId="mixing-settings-agents"
    >
      <ConnectAgentsSection />
      <AgentPermissionsSection />
      <TerminalAccessSection />
    </SettingsSubpage>
  )
}
