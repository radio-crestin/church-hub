import { createFileRoute } from '@tanstack/react-router'
import { Languages, Palette } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { SettingsSection } from '~/features/settings'
import { useI18n } from '~/provider/i18n-provider'
import { useTheme } from '~/provider/theme-provider'
import type { LanguagePreference } from '~/service/locale'
import type { ThemePreference } from '~/service/theme'
import { Select } from '~/ui/select'

export const Route = createFileRoute('/settings/appearance')({
  component: AppearanceSettings,
})

function AppearanceSettings() {
  const { t } = useTranslation('settings')
  // Always editable: whoever may not change the church computer's language
  // or theme changes this device's own (service/device-preferences).

  const {
    preference: languagePreference,
    setLanguagePreference,
    isLoading: isLanguageLoading,
  } = useI18n()
  const {
    preference: themePreference,
    setThemePreference,
    isLoading: isThemeLoading,
  } = useTheme()

  const languageOptions: { value: LanguagePreference; label: string }[] = [
    { value: 'system', label: t('sections.language.options.system') },
    { value: 'en', label: t('sections.language.options.english') },
    { value: 'ro', label: t('sections.language.options.romanian') },
  ]

  const themeOptions: { value: ThemePreference; label: string }[] = [
    { value: 'system', label: t('sections.theme.options.system') },
    { value: 'light', label: t('sections.theme.options.light') },
    { value: 'dark', label: t('sections.theme.options.dark') },
  ]

  return (
    <SettingsSection title={t('sections.appearance.title')}>
      {/* Language */}
      <div className="mb-6 space-y-2">
        <div className="flex items-center gap-2">
          <Languages strokeWidth={1.5} className="h-4 w-4 text-fg-label" />
          <label
            htmlFor="appearance-language"
            className="text-sm font-medium text-fg"
          >
            {t('sections.language.title')}
          </label>
        </div>
        <Select
          id="appearance-language"
          testId="appearance-language"
          options={languageOptions}
          value={languagePreference}
          onChange={setLanguagePreference}
          disabled={isLanguageLoading}
        />
        <p className="text-xs text-fg-label">
          {t('sections.language.description')}
        </p>
      </div>

      {/* Theme */}
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <Palette strokeWidth={1.5} className="h-4 w-4 text-fg-label" />
          <label
            htmlFor="appearance-theme"
            className="text-sm font-medium text-fg"
          >
            {t('sections.theme.title')}
          </label>
        </div>
        <Select
          id="appearance-theme"
          testId="appearance-theme"
          options={themeOptions}
          value={themePreference}
          onChange={setThemePreference}
          disabled={isThemeLoading}
        />
        <p className="text-xs text-fg-label">
          {t('sections.theme.description')}
        </p>
      </div>
    </SettingsSection>
  )
}
