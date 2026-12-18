import { useTranslation } from 'react-i18next'

import type { SettingsStatus } from '~/features/settings/registry'
import { useAgentStatus } from './useAgentStatus'

/** Settings › Mixing › AI agents' state: how many agents are working now, or connected. */
export function useAgentsSettingsStatus(): SettingsStatus | undefined {
  const { t } = useTranslation('mixing')
  const { data } = useAgentStatus()
  if (!data) return undefined
  const active = data.agents.filter((agent) => agent.active).length
  if (active > 0) {
    return {
      tone: 'ok',
      label: t('settingsPages.status.active', { count: active }),
    }
  }
  const connected = data.agents.filter((agent) => agent.connected).length
  if (connected > 0) {
    return {
      tone: 'ok',
      label: t('settingsPages.status.connected', { count: connected }),
    }
  }
  return { tone: 'off', label: t('settingsPages.status.none') }
}
