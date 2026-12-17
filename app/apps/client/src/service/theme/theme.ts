import type { Theme, ThemePreference } from './types'
import {
  churchOwnsAppearance,
  readDevicePreference,
  saveDevicePreference,
} from '../device-preferences'
import { getSetting, upsertSetting } from '../settings/settings'

const THEME_SETTING_KEY = 'theme'

/**
 * Detects the system theme preference from the browser
 * Returns 'light' or 'dark' based on system preference, defaults to 'dark'
 */
export function detectSystemTheme(): Theme {
  if (
    window.matchMedia &&
    window.matchMedia('(prefers-color-scheme: light)').matches
  ) {
    return 'light'
  }

  // Default to dark
  return 'dark'
}

/**
 * The saved theme preference: the church's, for whom it belongs to
 * (churchOwnsAppearance), else this device's own. Null when none is saved.
 */
export async function getThemePreference(): Promise<ThemePreference | null> {
  const value = (await churchOwnsAppearance('theme'))
    ? (await getSetting('app_settings', THEME_SETTING_KEY))?.value
    : readDevicePreference('theme')
  return isThemePreference(value) ? value : null
}

function isThemePreference(value: unknown): value is ThemePreference {
  return value === 'system' || value === 'light' || value === 'dark'
}

/** Saves the theme preference where getThemePreference reads it. */
export async function saveThemePreference(
  preference: ThemePreference,
): Promise<boolean> {
  if (!(await churchOwnsAppearance('theme'))) {
    saveDevicePreference('theme', preference)
    return true
  }
  return await upsertSetting('app_settings', {
    key: THEME_SETTING_KEY,
    value: preference,
  })
}

/**
 * Resolves the actual theme to use based on preference
 * If preference is 'system', detects system theme
 * If preference is a specific theme, returns that theme
 * If no preference is set, detects system theme
 */
export function resolveTheme(preference: ThemePreference | null): Theme {
  if (!preference || preference === 'system') {
    return detectSystemTheme()
  }

  return preference
}

/**
 * Gets the effective theme to use
 * Combines getting the preference and resolving it to an actual theme
 */
export async function getEffectiveTheme(): Promise<Theme> {
  const preference = await getThemePreference()
  return resolveTheme(preference)
}
