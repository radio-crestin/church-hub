import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { HostFxDialog } from './HostFxDialog'
import { callMixingTool } from '../../agents/service/callMixingTool'
import { hostFxKey } from '../constants'
import type { AudioDevice, HostFxLive } from '../types'
import { hostFxErrorText } from '../utils/hostFxErrorText'

interface InterfaceDialogProps {
  engine: HostFxLive['engine'] | undefined
  onClose: () => void
}

/**
 * "Audio interface": the sound card the engine plays through, and the
 * cards this computer has, the console's USB one marked. The audio process
 * opens the console's USB interface by itself.
 */
export function InterfaceDialog({ engine, onClose }: InterfaceDialogProps) {
  const { t } = useTranslation('mixing')
  const devices = useQuery({
    queryKey: hostFxKey('devices'),
    queryFn: () =>
      callMixingTool<{ devices: AudioDevice[] }>('osc_list_audio_devices'),
  })
  const listed = devices.data?.devices.filter((d) => d.id !== 'null') ?? []

  return (
    <HostFxDialog
      title={t('hostFx.interface.title')}
      description={t('hostFx.interface.description')}
      onClose={onClose}
      testId="hostfx-interface-dialog"
      footer={
        <Button onClick={onClose} className="max-sm:h-11">
          {t('hostFx.done')}
        </Button>
      }
    >
      <div className="space-y-4">
        <div>
          <h3 className="text-sm font-medium text-fg">
            {t('hostFx.interface.now')}
          </h3>
          <p
            className="text-sm text-fg-label"
            data-testid="hostfx-interface-now"
          >
            {engine?.device ?? t('hostFx.interface.none')}
          </p>
          {engine?.message && (
            <p className="text-xs text-fg-hint">{engine.message}</p>
          )}
        </div>
        <div>
          <h3 className="mb-1.5 text-sm font-medium text-fg">
            {t('hostFx.interface.cards')}
          </h3>
          {devices.error && (
            <p className="text-sm text-fg-label">
              {hostFxErrorText(devices.error, t)}
            </p>
          )}
          {devices.isLoading && (
            <p className="text-sm text-fg-hint">{t('hostFx.reading')}</p>
          )}
          {devices.data && listed.length === 0 && (
            <p className="text-sm text-fg-hint">
              {t('hostFx.interface.noCards')}
            </p>
          )}
          <ul className="divide-y divide-line rounded-lg border border-line empty:hidden">
            {listed.map((device) => (
              <li key={device.id} className="px-3 py-2">
                <p className="text-sm text-fg">
                  {device.name}
                  {device.mixer && (
                    <span className="ml-2 text-xs text-fg-hint">
                      {t('hostFx.interface.console')}
                    </span>
                  )}
                </p>
                <p className="text-xs tabular-nums text-fg-hint">
                  {t('hostFx.interface.channels', {
                    host: device.host,
                    inputs: device.inputs,
                    outputs: device.outputs,
                  })}
                </p>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </HostFxDialog>
  )
}
