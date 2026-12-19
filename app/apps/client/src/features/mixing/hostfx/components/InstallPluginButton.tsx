import type { TFunction } from 'i18next'
import { useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { useToast } from '~/ui/toast'
import { BrowserAction } from './BrowserAction'
import { MixingRequestError } from '../../service/MixingRequestError'
import { useInstallPlugin } from '../hooks/useInstallPlugin'
import type { PluginInstall } from '../types'
import { hostFxErrorText } from '../utils/hostFxErrorText'

/** What an install did, in a sentence: the plug-ins it brought, or the one that didn't load. */
function installedText(result: PluginInstall, file: string, t: TFunction) {
  const blocked = result.installed.find((bundle) => bundle.blocked)
  if (blocked) return t('hostFx.plugins.installedBlocked', { file })
  const names = result.installed.flatMap((b) => b.plugins.map((p) => p.name))
  if (names.length === 0) return t('hostFx.plugins.installedScanning', { file })
  return t('hostFx.plugins.installed', { names: names.join(', ') })
}

/**
 * "Install a plug-in…": sends a .vst3, .clap or .zip file to the church PC,
 * which puts it in Church Hub's own plug-in folder and scans for it.
 */
export function InstallPluginButton() {
  const { t } = useTranslation('mixing')
  const { showToast } = useToast()
  const input = useRef<HTMLInputElement>(null)
  const install = useInstallPlugin()

  const send = (file: File) =>
    install.mutate(file, {
      onSuccess: (result) => {
        const blocked = result.installed.some((bundle) => bundle.blocked)
        showToast(
          installedText(result, file.name, t),
          blocked ? 'error' : 'success',
        )
      },
      onError: (error) =>
        showToast(
          error instanceof MixingRequestError && error.status === 413
            ? t('hostFx.plugins.tooBig')
            : hostFxErrorText(error, t),
          'error',
        ),
    })

  return (
    <>
      <input
        ref={input}
        type="file"
        accept=".vst3,.clap,.zip"
        className="hidden"
        data-testid="hostfx-install-plugin-file"
        onChange={(event) => {
          const file = event.target.files?.[0]
          event.target.value = ''
          if (file) send(file)
        }}
      />
      <BrowserAction
        disabled={install.isPending}
        onClick={() => input.current?.click()}
        data-testid="hostfx-install-plugin"
      >
        {install.isPending
          ? t('hostFx.plugins.installing', {
              percent: Math.round(install.progress * 100),
            })
          : t('hostFx.plugins.install')}
      </BrowserAction>
    </>
  )
}
