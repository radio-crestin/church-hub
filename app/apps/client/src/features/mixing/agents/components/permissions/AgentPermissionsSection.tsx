import { useTranslation } from 'react-i18next'

import { SettingsSection } from '~/features/settings/components/SettingsSection'
import { PermissionModeRow } from './PermissionModeRow'
import { useAgentPermissionModes } from '../../hooks/useAgentPermissionModes'
import { CLAUDE_CODE_MODES, CODEX_MODES } from '../../permissionModes'

/**
 * Settings › Mixing › AI agents › Permissions: how much Claude Code and
 * Codex may do without asking when Church Hub starts them; an
 * administrator's choice.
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
        modes={CLAUDE_CODE_MODES}
        value={data?.claudeCode}
        disabled={disabled}
        onChange={(claudeCode) => change.mutate({ claudeCode })}
      />
      <PermissionModeRow
        agent="codex"
        name={t('agents.connect.clients.codex')}
        modes={CODEX_MODES}
        value={data?.codex}
        disabled={disabled}
        onChange={(codex) => change.mutate({ codex })}
      />
      {(modes.isError || change.isError) && (
        <p className="mt-2 text-sm text-fg-hint">
          {t('agents.permissions.failed')}
        </p>
      )}
    </SettingsSection>
  )
}
