import {
  ANALYSIS_SETTINGS_KEY,
  readAnalysisSettings,
} from './readAnalysisSettings'
import type { AnalysisSettings } from './types'
import { upsertSetting } from '../../settings'
import { emitMixingEvent } from '../mixingEvents'

export function upsertAnalysisSettings(
  change: Partial<AnalysisSettings>,
): AnalysisSettings {
  const next = { ...readAnalysisSettings(), ...change }
  const result = upsertSetting('app_settings', {
    key: ANALYSIS_SETTINGS_KEY,
    value: JSON.stringify(next),
  })
  if (!result.success) {
    throw new Error(`Saving the analysis setting failed: ${result.error}`)
  }
  emitMixingEvent({ type: 'analysis' })
  return next
}
