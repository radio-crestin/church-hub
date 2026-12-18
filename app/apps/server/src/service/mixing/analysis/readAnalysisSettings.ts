import type { AnalysisSettings } from './types'
import { getSetting } from '../../settings'

/** This PC's setting (app_settings, never synced). */
export const ANALYSIS_SETTINGS_KEY = 'mixing_analysis'

/** Off until a person allows it; once allowed, Python installs by itself unless they turn that off. */
export function readAnalysisSettings(): AnalysisSettings {
  const value = getSetting('app_settings', ANALYSIS_SETTINGS_KEY)?.value
  const saved = value ? (JSON.parse(value) as Partial<AnalysisSettings>) : {}
  return {
    allowed: saved.allowed === true,
    autoInstall: saved.autoInstall !== false,
  }
}
