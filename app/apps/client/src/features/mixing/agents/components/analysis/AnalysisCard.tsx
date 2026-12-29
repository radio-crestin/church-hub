import { useTranslation } from 'react-i18next'

import { SettingsSection } from '~/features/settings/components/SettingsSection'
import { SwitchRow } from '~/ui/switch/SwitchRow'
import { EnvRow } from './EnvRow'
import type { AnalysisEnv, AnalysisSettings } from '../../analysisTypes'
import { useMixingTool } from '../../hooks/useMixingTool'
import { useMixingToolAction } from '../../hooks/useMixingToolAction'

interface AnalysisCardProps {
  canSetup: boolean
}

/**
 * Settings › Mixing › Listening and analysis: whether agents may install Python and Rust on
 * this computer (off until an administrator allows it), and each one's state with
 * Install or Remove. Both live in the app's data folder.
 */
export function AnalysisCard({ canSetup }: AnalysisCardProps) {
  const { t } = useTranslation('mixing')
  const settings = useMixingTool<AnalysisSettings>(
    'analysis',
    'app_python_settings',
    {},
    canSetup,
  )
  const python = useMixingTool<AnalysisEnv>('analysis', 'python_env')
  const rust = useMixingTool<AnalysisEnv>('analysis', 'rust_env')
  const change = useMixingToolAction<Partial<AnalysisSettings>>(
    'analysis',
    'app_python_settings',
  )
  const installPython = useMixingToolAction<{ install: true }>(
    'analysis',
    'python_env',
  )
  const removePython = useMixingToolAction<object>(
    'analysis',
    'app_python_remove',
  )
  const rustAction = useMixingToolAction<{ install?: true; remove?: true }>(
    'analysis',
    'rust_env',
  )
  const allowed = settings.data?.allowed ?? false
  const canAllow = settings.data?.canAllow ?? false
  const canInstall = canSetup && allowed

  return (
    <SettingsSection
      title={t('agents.analysis.title')}
      description={t('agents.analysis.description')}
      testId="mixing-analysis"
    >
      <div className="mt-2 flex flex-col">
        <SwitchRow
          label={t('agents.analysis.allow')}
          description={t(
            canAllow
              ? 'agents.analysis.allowHint'
              : 'agents.analysis.allowAdminOnly',
          )}
          checked={allowed}
          onCheckedChange={(on) => change.mutate({ allowed: on })}
          disabled={!canSetup || !settings.data || (!allowed && !canAllow)}
          testId="mixing-analysis-allow"
        />
        <SwitchRow
          label={t('agents.analysis.autoInstall')}
          description={t('agents.analysis.autoInstallHint')}
          checked={allowed && (settings.data?.autoInstall ?? false)}
          onCheckedChange={(on) => change.mutate({ autoInstall: on })}
          disabled={!canInstall || !canAllow}
          testId="mixing-analysis-auto-install"
        />
        <div className="mt-2">
          <EnvRow
            env="python"
            data={python.data}
            canInstall={canInstall}
            canRemove={canSetup}
            onInstall={() => installPython.mutate({ install: true })}
            onRemove={() => removePython.mutate({})}
            busy={installPython.isPending || removePython.isPending}
          />
          <EnvRow
            env="rust"
            data={rust.data}
            canInstall={canInstall}
            canRemove={canSetup}
            onInstall={() => rustAction.mutate({ install: true })}
            onRemove={() => rustAction.mutate({ remove: true })}
            busy={rustAction.isPending}
          />
        </div>
      </div>
    </SettingsSection>
  )
}
