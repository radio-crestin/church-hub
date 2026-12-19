import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { NativeSelect } from '~/ui/select'
import { HostFxDialog } from './HostFxDialog'
import { callMixingTool } from '../../agents/service/callMixingTool'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { hostFxKey } from '../constants'
import { useHostFxAction } from '../hooks/useHostFxAction'
import { useHostFxSettings } from '../hooks/useHostFxSettings'
import type { AudioDevice, HostFxInterface, HostFxLive } from '../types'
import { deviceText } from '../utils/deviceText'
import { engineText } from '../utils/engineText'
import { hostFxErrorText } from '../utils/hostFxErrorText'

interface InterfaceDialogProps {
  engine: HostFxLive['engine'] | undefined
  /** May choose the interface (mixing.setup); others only see it. */
  canSetup: boolean
  onClose: () => void
}

/** Buffer sizes offered, in samples: smaller is less delay, larger is safer. */
const BUFFERS = [32, 64, 128, 256, 512, 1024]
const DEFAULT_BUFFER = 64

const label = 'mb-1 block text-sm text-fg-label'

/**
 * "Audio interface": the sound card the effects play through (automatic:
 * the console's USB interface), its sample rate and buffer size. A running
 * engine moves to the new choice at once.
 */
export function InterfaceDialog({
  engine,
  canSetup,
  onClose,
}: InterfaceDialogProps) {
  const { t } = useTranslation('mixing')
  const settings = useHostFxSettings()
  // The practice mixer's own card (a band on its inputs) isn't listed: automatic picks it.
  const practice = useMixingConsole().status?.console?.kind === 'practice'
  const save = useHostFxAction<{ interface: HostFxInterface }>(
    'host_fx_settings',
  )
  const devices = useQuery({
    queryKey: hostFxKey('devices'),
    queryFn: () =>
      callMixingTool<{ devices: AudioDevice[] }>('osc_list_audio_devices', {
        refresh: true,
      }),
  })
  const [edited, setEdited] = useState<HostFxInterface | null>(null)
  const chosen = edited ?? settings.data?.interface
  const listed = devices.data?.devices.filter((d) => d.id !== 'null') ?? []
  const usb = listed.find((d) => d.mixer)
  const device = chosen?.deviceId
    ? listed.find((d) => d.id === chosen.deviceId)
    : usb
  const change = (patch: Partial<HostFxInterface>) =>
    chosen && setEdited({ ...chosen, ...patch })

  const cards = [
    {
      value: '',
      label: practice
        ? t('hostFx.interface.automatic', {
            name: t('hostFx.interface.practiceCard'),
          })
        : usb
          ? t('hostFx.interface.automatic', { name: usb.name })
          : t('hostFx.interface.automaticNone'),
    },
    ...listed.map((d) => ({
      value: d.id,
      label: d.mixer ? `${d.name} · ${t('hostFx.interface.console')}` : d.name,
    })),
    // A saved card that isn't plugged in now stays chosen, marked missing.
    ...(chosen?.deviceId && !listed.some((d) => d.id === chosen.deviceId)
      ? [
          {
            value: chosen.deviceId,
            label: t('hostFx.interface.missing', { id: chosen.deviceId }),
          },
        ]
      : []),
  ]
  const rates = [
    {
      value: '',
      label: device?.defaultSampleRate
        ? t('hostFx.interface.rateOwn', {
            rate: device.defaultSampleRate / 1000,
          })
        : t('hostFx.interface.rateOwnUnknown'),
    },
    ...(device?.sampleRates ?? []).map((rate) => ({
      value: String(rate),
      label: t('hostFx.interface.rate', { rate: rate / 1000 }),
    })),
  ]
  const range = device?.bufferSizes
  const buffers = BUFFERS.filter(
    (n) => !range || (n >= range.min && n <= range.max),
  ).map((n) => ({
    value: String(n),
    label: t(
      n === DEFAULT_BUFFER
        ? 'hostFx.interface.bufferDefault'
        : 'hostFx.interface.buffer',
      { n, ms: ((n / (device?.defaultSampleRate ?? 48000)) * 1000).toFixed(1) },
    ),
  }))
  const error = settings.error ?? devices.error ?? save.error

  return (
    <HostFxDialog
      title={t('hostFx.interface.title')}
      description={t('hostFx.interface.description')}
      onClose={onClose}
      testId="hostfx-interface-dialog"
      footer={
        canSetup ? (
          <>
            <Button variant="ghost" onClick={onClose} className="max-sm:h-11">
              {t('hostFx.cancel')}
            </Button>
            <Button
              disabled={!edited || save.isPending}
              onClick={() =>
                edited &&
                save.mutate({ interface: edited }, { onSuccess: onClose })
              }
              className="max-sm:h-11"
              data-testid="hostfx-interface-save"
            >
              {t('hostFx.interface.save')}
            </Button>
          </>
        ) : (
          <Button onClick={onClose} className="max-sm:h-11">
            {t('hostFx.done')}
          </Button>
        )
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
            {engine?.device
              ? deviceText(engine.device, t)
              : t('hostFx.interface.none')}
          </p>
          {engine?.message && (
            <p className="text-xs text-fg-hint">
              {engineText(engine.message, t)}
            </p>
          )}
        </div>
        {error && (
          <p className="text-sm text-fg-label">{hostFxErrorText(error, t)}</p>
        )}
        {(devices.isLoading || settings.isLoading) && (
          <p className="text-sm text-fg-hint">{t('hostFx.reading')}</p>
        )}
        {chosen && devices.data && (
          <>
            <div>
              <label htmlFor="hostfx-interface-card" className={label}>
                {t('hostFx.interface.card')}
              </label>
              <NativeSelect
                id="hostfx-interface-card"
                value={chosen.deviceId}
                options={cards}
                disabled={!canSetup}
                onChange={(deviceId) =>
                  change({ deviceId, sampleRate: null, bufferFrames: null })
                }
                testId="hostfx-interface-card"
              />
              <p className="mt-1 text-xs tabular-nums text-fg-hint">
                {device
                  ? t('hostFx.interface.channels', {
                      host: device.host,
                      inputs: device.inputs,
                      outputs: device.outputs,
                    })
                  : practice && !chosen.deviceId
                    ? t('hostFx.interface.practiceHelp')
                    : t('hostFx.interface.noConsole')}
              </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="hostfx-interface-rate" className={label}>
                  {t('hostFx.interface.rateLabel')}
                </label>
                <NativeSelect
                  id="hostfx-interface-rate"
                  value={chosen.sampleRate ? String(chosen.sampleRate) : ''}
                  options={rates}
                  disabled={!canSetup}
                  onChange={(value) =>
                    change({ sampleRate: value ? Number(value) : null })
                  }
                  testId="hostfx-interface-rate"
                />
              </div>
              <div>
                <label htmlFor="hostfx-interface-buffer" className={label}>
                  {t('hostFx.interface.bufferLabel')}
                </label>
                <NativeSelect
                  id="hostfx-interface-buffer"
                  value={String(chosen.bufferFrames ?? DEFAULT_BUFFER)}
                  options={buffers}
                  disabled={!canSetup}
                  onChange={(value) => {
                    const n = Number(value)
                    change({ bufferFrames: n === DEFAULT_BUFFER ? null : n })
                  }}
                  testId="hostfx-interface-buffer"
                />
              </div>
            </div>
            <p className="text-xs text-fg-hint">
              {t('hostFx.interface.bufferHelp')}
            </p>
          </>
        )}
      </div>
    </HostFxDialog>
  )
}
