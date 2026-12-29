import { useTranslation } from 'react-i18next'

import { SettingsSubpage } from '~/features/settings'
import { usePermissions } from '~/provider/permissions-provider'
import { ConnectAgentsSection } from '../../agents/components/connect/ConnectAgentsSection'
import { AgentPermissionsSection } from '../../agents/components/permissions/AgentPermissionsSection'
import { AgentThinkingSection } from '../../agents/components/thinking/AgentThinkingSection'
import { TerminalAccessSection } from '../../terminals/components/TerminalAccessSection'
import { PreacherChannelRow } from '../setup/PreacherChannelRow'

/** Settings › Mixing › AI agents: connecting Claude Code, Codex or Claude Desktop, what they may do, how much they think, who reaches their terminals, and the preacher's channel, which they never turn down. */
export function AgentsSettingsPage() {
  const { t } = useTranslation('mixing')
  const canSetup = usePermissions().hasPermission('mixing.setup')
  return (
    <SettingsSubpage
      title={t('settingsPages.rail.agents')}
      testId="mixing-settings-agents"
    >
      <ConnectAgentsSection />
      <AgentPermissionsSection />
      <AgentThinkingSection />
      <TerminalAccessSection />
      <PreacherChannelRow canSetup={canSetup} />
    </SettingsSubpage>
  )
}
