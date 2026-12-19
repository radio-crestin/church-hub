import type { Language, LanguagePreference } from './types'
import {
  churchOwnsAppearance,
  readDevicePreference,
  saveDevicePreference,
} from '../device-preferences'
import { getSetting, upsertSetting } from '../settings/settings'

const LANGUAGE_SETTING_KEY = 'language'

/**
 * Detects the system language from the browser
 * Returns 'en' or 'ro' based on system language, defaults to 'en'
 */
export function detectSystemLanguage(): Language {
  const systemLang = navigator.language.toLowerCase()

  // Check if Romanian
  if (systemLang.startsWith('ro')) {
    return 'ro'
  }

  // Default to English
  return 'en'
}

/**
 * The saved language preference: the church's, for whom it belongs to
 * (churchOwnsAppearance), else this device's own. Null when none is saved.
 */
export async function getLanguagePreference(): Promise<LanguagePreference | null> {
  const value = (await churchOwnsAppearance('language'))
    ? (await getSetting('app_settings', LANGUAGE_SETTING_KEY))?.value
    : readDevicePreference('language')
  return isLanguagePreference(value) ? value : null
}

function isLanguagePreference(value: unknown): value is LanguagePreference {
  return value === 'system' || value === 'en' || value === 'ro'
}

/** Saves the language preference where getLanguagePreference reads it. */
export async function saveLanguagePreference(
  preference: LanguagePreference,
): Promise<boolean> {
  if (!(await churchOwnsAppearance('language'))) {
    saveDevicePreference('language', preference)
    return true
  }
  return await upsertSetting('app_settings', {
    key: LANGUAGE_SETTING_KEY,
    value: preference,
  })
}

/**
 * Resolves the actual language to use based on preference
 * If preference is 'system', detects system language
 * If preference is a specific language, returns that language
 * If no preference is set, detects system language
 */
export function resolveLanguage(
  preference: LanguagePreference | null,
): Language {
  if (!preference || preference === 'system') {
    return detectSystemLanguage()
  }

  return preference
}

/**
 * Gets the effective language to use
 * Combines getting the preference and resolving it to an actual language
 */
export async function getEffectiveLanguage(): Promise<Language> {
  const preference = await getLanguagePreference()
  return resolveLanguage(preference)
}
