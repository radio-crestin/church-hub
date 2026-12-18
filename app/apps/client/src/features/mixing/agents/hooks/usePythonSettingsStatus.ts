import { useTranslation } from 'react-i18next'

import type {
  SettingsStatus,
  SettingsStatusTone,
} from '~/features/settings/registry'
import { useMixingTool } from './useMixingTool'
import type { AnalysisEnv, EnvStatus } from '../analysisTypes'

const TONES: Record<EnvStatus, SettingsStatusTone> = {
  ready: 'ok',
  installing: 'busy',
  failed: 'error',
  missing: 'off',
}

/** Settings › Mixing › Python's state: whether agents' Python is ready. */
export function usePythonSettingsStatus(): SettingsStatus | undefined {
  const { t } = useTranslation('mixing')
  const { data } = useMixingTool<AnalysisEnv>('analysis', 'python_env')
  if (!data) return undefined
  return {
    tone: TONES[data.status],
    label: t(`agents.analysis.status.${data.status}`),
  }
}
