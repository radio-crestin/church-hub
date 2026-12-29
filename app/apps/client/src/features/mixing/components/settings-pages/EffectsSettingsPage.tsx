import { useTranslation } from 'react-i18next'

import { SettingsSubpage } from '~/features/settings'
import { AllowPluginsSection } from '../../hostfx/components/AllowPluginsSection'
import { HostFxOverview } from '../../hostfx/components/HostFxOverview'
import { InterfaceSettings } from '../../hostfx/components/InterfaceSettings'
import { PluginSettings } from '../../hostfx/components/PluginSettings'
import { VoiceIsolatorSettings } from '../../hostfx/components/VoiceIsolatorSettings'
import { useHostFxSettings } from '../../hostfx/hooks/useHostFxSettings'

/** Settings › Mixing › Effects on this computer: every one there is, the sound card they play through, the files one of them needs, whether plug-ins are allowed and, for an administrator who allowed them, the plug-ins. */
export function EffectsSettingsPage() {
  const { t } = useTranslation('mixing')
  const { data: settings } = useHostFxSettings()
  return (
    <SettingsSubpage
      title={t('settingsPages.rail.effects')}
      testId="mixing-settings-effects"
    >
      <HostFxOverview />
      <InterfaceSettings />
      <VoiceIsolatorSettings />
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
