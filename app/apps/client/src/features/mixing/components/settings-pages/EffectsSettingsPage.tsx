import { useTranslation } from 'react-i18next'

import { SettingsSubpage } from '~/features/settings'
import { HostFxOverview } from '../../hostfx/components/HostFxOverview'
import { InterfaceSettings } from '../../hostfx/components/InterfaceSettings'
import { PluginSettings } from '../../hostfx/components/PluginSettings'
import { VoiceIsolatorSettings } from '../../hostfx/components/VoiceIsolatorSettings'
import { useHostFxSettings } from '../../hostfx/hooks/useHostFxSettings'

/** Settings › Mixing › Effects on this computer: every one there is, the sound card they play through, the files one of them needs and, for an administrator, the plug-ins. */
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
      {settings?.canAllow && (
        <PluginSettings allowed={settings.pluginsAllowed} />
      )}
    </SettingsSubpage>
  )
}
