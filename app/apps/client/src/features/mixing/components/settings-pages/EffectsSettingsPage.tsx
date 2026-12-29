import { useTranslation } from 'react-i18next'

import { SettingsSubpage } from '~/features/settings'
import { AllowPluginsSection } from '../../hostfx/components/AllowPluginsSection'
import { InterfaceSettings } from '../../hostfx/components/InterfaceSettings'
import { PluginSettings } from '../../hostfx/components/PluginSettings'
import { useHostFxSettings } from '../../hostfx/hooks/useHostFxSettings'

/** Settings › Mixing › Effects on this computer: the sound card they play through, whether plug-ins are allowed and, for an administrator who allowed them, the plug-ins. */
export function EffectsSettingsPage() {
  const { t } = useTranslation('mixing')
  const { data: settings } = useHostFxSettings()
  return (
    <SettingsSubpage
      title={t('settingsPages.rail.effects')}
      testId="mixing-settings-effects"
    >
      <InterfaceSettings />
      {settings && (
        <AllowPluginsSection
          on={settings.pluginsAllowed}
          canAllow={settings.canAllow}
        />
      )}
      {settings?.canAllow && settings.pluginsAllowed && <PluginSettings />}
    </SettingsSubpage>
  )
}
