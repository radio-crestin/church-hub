import { useTranslation } from 'react-i18next'

import { useToast } from '~/ui/toast'
import { BrowserAction } from './BrowserAction'
import { InstallPluginButton } from './InstallPluginButton'
import { useHostFxAction } from '../hooks/useHostFxAction'
import { hostFxErrorText } from '../utils/hostFxErrorText'

/** What only an administrator does with plug-ins, which are other companies' code: install one, or scan this computer for them. */
export function PluginActions() {
  const { t } = useTranslation('mixing')
  const { showToast } = useToast()
  const scan = useHostFxAction<object>('host_fx_plugins')
  return (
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
              onError: (error) => showToast(hostFxErrorText(error, t), 'error'),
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
  )
}
