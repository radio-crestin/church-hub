import type { AnalysisSettings } from './types'
import { getSetting } from '../../settings'

/** This PC's setting (app_settings, never synced). */
export const ANALYSIS_SETTINGS_KEY = 'mixing_analysis'

/** On unless a person turned it off here: then agents install nothing. */
export function readAnalysisSettings(): AnalysisSettings {
  const value = getSetting('app_settings', ANALYSIS_SETTINGS_KEY)?.value
  const saved = value ? (JSON.parse(value) as Partial<AnalysisSettings>) : {}
  return { allowed: (saved.allowed ?? true) === true }
}
