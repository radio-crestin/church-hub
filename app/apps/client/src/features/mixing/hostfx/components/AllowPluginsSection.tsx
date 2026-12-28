import { useTranslation } from 'react-i18next'

import { SettingsSection } from '~/features/settings/components/SettingsSection'
import { SwitchRow } from '~/ui/switch/SwitchRow'
import { useToast } from '~/ui/toast'
import { useHostFxAction } from '../hooks/useHostFxAction'
import { hostFxErrorText } from '../utils/hostFxErrorText'

interface AllowPluginsSectionProps {
  on: boolean
  /** An administrator: a plug-in is a program that runs on this computer. */
  canAllow: boolean
}

/** Whether effects may be plug-ins installed on this computer. */
export function AllowPluginsSection({
  on,
  canAllow,
}: AllowPluginsSectionProps) {
  const { t } = useTranslation('mixing')
  const { showToast } = useToast()
  const allow = useHostFxAction<object>('host_fx_settings')
  return (
    <SettingsSection
      title={t('hostFx.browser.plugins')}
      testId="hostfx-plugins-allowed"
    >
      <SwitchRow
        label={t('hostFx.plugins.allow')}
        description={t(
          canAllow
            ? 'hostFx.plugins.allowHint'
            : 'hostFx.plugins.allowAdminOnly',
        )}
        checked={on}
        onCheckedChange={(pluginsAllowed) =>
          allow.mutate(
            { pluginsAllowed },
            {
              onError: (error) => showToast(hostFxErrorText(error, t), 'error'),
            },
          )
        }
        disabled={!canAllow || allow.isPending}
        testId="hostfx-allow-plugins"
      />
    </SettingsSection>
  )
}
