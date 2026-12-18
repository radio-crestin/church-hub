import { useTranslation } from 'react-i18next'

import { SettingsStatusDot } from '~/features/settings/components/SettingsStatusDot'
import type { AgentStatus } from '../../types'

interface StatePart {
  key: string
  label: string
  on: boolean
  /** Green is a working connection only; being installed is grey. */
  tone: 'ok' | 'busy' | 'off'
}

/** What an agent is now: installed, connected, active; each with its dot. */
export function AgentStateLine({
  status,
}: {
  status: AgentStatus | undefined
}) {
  const { t } = useTranslation('mixing')
  if (!status) return null
  const parts: StatePart[] = []
  if (status.installed !== null) {
    parts.push({
      key: 'installed',
      label: t(
        status.installed
          ? 'agents.connect.state.installed'
          : 'agents.connect.state.notInstalled',
      ),
      on: status.installed,
      tone: status.installed ? 'busy' : 'off',
    })
  }
  if (status.installed && status.connected !== null) {
    parts.push({
      key: 'connected',
      label: t(
        status.connected
          ? 'agents.connect.state.connected'
          : 'agents.connect.state.notConnected',
      ),
      on: status.connected,
      tone: status.connected ? 'ok' : 'off',
    })
  }
  if (status.active) {
    parts.push({
      key: 'active',
      label: t('agents.connect.state.active'),
      on: true,
      tone: 'ok',
    })
  }
  if (parts.length === 0) {
    return (
      <p className="text-sm text-fg-hint">{t('agents.connect.state.byHand')}</p>
    )
  }
  return (
    <ul className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-fg-label">
      {parts.map((part) => (
        <li
          key={part.key}
          data-testid={`mixing-agent-${status.id}-${part.key}`}
          data-on={part.on}
          className="flex items-center gap-1.5"
        >
          <SettingsStatusDot tone={part.tone} />
          {part.label}
        </li>
      ))}
    </ul>
  )
}
