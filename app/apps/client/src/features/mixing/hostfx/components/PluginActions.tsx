import { useTranslation } from 'react-i18next'

import { useToast } from '~/ui/toast'
import { BrowserAction } from './BrowserAction'
import { InstallPluginButton } from './InstallPluginButton'
import { useHostFxAction } from '../hooks/useHostFxAction'
import { useHostFxSettings } from '../hooks/useHostFxSettings'
import { hostFxErrorText } from '../utils/hostFxErrorText'

/** What only an administrator does with plug-ins, which are other companies' code: allow them on this computer, then install one or scan for them. */
export function PluginActions() {
  const { t } = useTranslation('mixing')
  const { showToast } = useToast()
  const { data: settings } = useHostFxSettings()
  const allow = useHostFxAction<{ pluginsAllowed: boolean }>('host_fx_settings')
  const scan = useHostFxAction<object>('host_fx_plugins')
  if (!settings?.canAllow) return null
  return (
    <>
      {settings?.canAllow && !settings.pluginsAllowed && (
        <BrowserAction
          disabled={allow.isPending}
          onClick={() =>
            allow.mutate(
              { pluginsAllowed: true },
              {
                onError: (error) =>
                  showToast(hostFxErrorText(error, t), 'error'),
              },
            )
          }
          data-testid="hostfx-allow-plugins"
        >
          {t('hostFx.browser.allow')}
        </BrowserAction>
      )}
      {settings?.canAllow && settings.pluginsAllowed && (
        <>
          <InstallPluginButton />
          <BrowserAction
            disabled={scan.isPending}
            onClick={() =>
              scan.mutate(
                { rescan: true },
                {
                  onSuccess: () =>
                    showToast(t('hostFx.browser.scanned'), 'success'),
                  onError: (error) =>
                    showToast(hostFxErrorText(error, t), 'error'),
                },
              )
            }
            data-testid="hostfx-scan-plugins"
          >
            {scan.isPending
              ? t('hostFx.browser.scanning')
              : t('hostFx.browser.scan')}
          </BrowserAction>
        </>
      )}
    </>
  )
}
