import { useTranslation } from 'react-i18next'

import { SettingsSection } from '~/features/settings/components/SettingsSection'
import { PermissionModeRow } from './PermissionModeRow'
import { useAgentPermissionModes } from '../../hooks/useAgentPermissionModes'

/**
 * Settings › Mixing › AI agents › Commands: whether Claude Code and Codex run
 * commands on this computer, and ask first; the choice of whoever may use
 * its terminals.
 */
export function AgentPermissionsSection() {
  const { t } = useTranslation('mixing')
  const { modes, change } = useAgentPermissionModes()
  const data = modes.data
  const disabled = !data?.canChange || change.isPending

  return (
    <SettingsSection
      title={t('agents.permissions.title')}
      description={t('agents.permissions.description')}
      testId="mixing-agent-permissions"
    >
      {data && !data.canChange && (
        <p
          data-testid="mixing-agent-permissions-admin-only"
          className="mb-3 text-sm text-fg-hint"
        >
          {t('agents.permissions.adminOnly')}
        </p>
      )}
      <PermissionModeRow
        agent="claudeCode"
        name={t('agents.connect.clients.claude-code')}
        value={data?.claudeCode}
        disabled={disabled}
        onChange={(claudeCode) => change.mutate({ claudeCode })}
      />
      <PermissionModeRow
        agent="codex"
        name={t('agents.connect.clients.codex')}
        value={data?.codex}
        disabled={disabled}
        onChange={(codex) => change.mutate({ codex })}
        note={
          data?.codex === 'ask' && data.codexSetsApproval
            ? t('agents.permissions.codexSetsApproval')
            : undefined
        }
      />
      {(modes.isError || change.isError) && (
        <p className="mt-2 text-sm text-fg-hint">
          {t('agents.permissions.failed')}
        </p>
      )}
    </SettingsSection>
  )
}
