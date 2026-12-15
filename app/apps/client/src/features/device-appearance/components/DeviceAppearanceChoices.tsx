import { useTranslation } from 'react-i18next'

import { useI18n } from '~/provider/i18n-provider'
import { usePermissions } from '~/provider/permissions-provider'
import { useTheme } from '~/provider/theme-provider'
import { ownsChurchAppearance } from '~/service/device-preferences'
import type { LanguagePreference } from '~/service/locale'
import type { ThemePreference } from '~/service/theme'
import { Select } from '~/ui/select'

/**
 * The language and theme of this device, in the account menu of someone
 * whose theme is their own (a phone's member, a guest, any web account).
 * Each is saved where it belongs (ownsChurchAppearance). The church
 * computer's admin changes its own in Settings › Appearance instead.
 */
export function DeviceAppearanceChoices() {
  const { t } = useTranslation('settings')
  const { isApp, permissions } = usePermissions()
  const { preference: language, setLanguagePreference } = useI18n()
  const { preference: theme, setThemePreference } = useTheme()

  // Shown while the theme is this device's own (a member, any web account).
  if (ownsChurchAppearance({ isApp, permissions }, 'theme')) return null

  return (
    <div
      className="-mx-1 mt-1 grid grid-cols-2 gap-2 border-t border-line px-2.5 pb-1.5 pt-2"
      data-testid="device-appearance"
    >
      <label className="min-w-0 space-y-1">
        <span className="block text-xs font-medium text-fg-hint">
          {t('sections.language.title')}
        </span>
        <Select<LanguagePreference>
          id="device-language"
          testId="device-language"
          size="sm"
          value={language}
          onChange={setLanguagePreference}
          options={[
            { value: 'ro', label: 'Română' },
            { value: 'en', label: 'English' },
            { value: 'system', label: t('sections.language.options.system') },
          ]}
        />
      </label>
      <label className="min-w-0 space-y-1">
        <span className="block text-xs font-medium text-fg-hint">
          {t('sections.theme.title')}
        </span>
        <Select<ThemePreference>
          id="device-theme"
          testId="device-theme"
          size="sm"
          value={theme}
          onChange={setThemePreference}
          options={[
            { value: 'light', label: t('sections.theme.options.light') },
            { value: 'dark', label: t('sections.theme.options.dark') },
            { value: 'system', label: t('sections.theme.options.system') },
          ]}
        />
      </label>
    </div>
  )
}
