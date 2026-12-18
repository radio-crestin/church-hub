import { useId } from 'react'
import { useTranslation } from 'react-i18next'

import { ToolError } from './ToolError'
import { useMixingTool } from '../../agents/hooks/useMixingTool'
import { useRecordingAction } from '../hooks/useRecordingAction'
import type { AudioDevice, RecordingCard } from '../types'

interface SoundCardSettingProps {
  /** The card the console's recordings use now (recording_settings). */
  current: RecordingCard | null | undefined
  canSetup: boolean
}

/** The computer's sound card the console records from and plays through, remembered for the console. */
export function SoundCardSetting({ current, canSetup }: SoundCardSettingProps) {
  const { t } = useTranslation('mixing')
  const id = useId()
  const devices = useMixingTool<{ devices: AudioDevice[] }>(
    'recordings',
    'osc_list_audio_devices',
  )
  const choose = useRecordingAction<{ audioDevice: string }>(
    'osc_set_audio_device',
  )
  const inputs = (devices.data?.devices ?? []).filter((d) => d.inputs > 0)
  const value = inputs.find((d) => d.id === current?.id)?.id ?? ''
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium text-fg">
        {t('recordings.settings.soundCard')}
      </label>
      <select
        id={id}
        value={value}
        disabled={!canSetup || choose.isPending}
        data-testid="mixing-recordings-sound-card"
        onChange={(e) => choose.mutate({ audioDevice: e.target.value })}
        className="h-9 rounded-[10px] bg-field px-3 text-sm text-fg focus:outline-none focus:ring-1 focus:ring-inset focus:ring-focus disabled:text-fg-hint max-md:h-11 max-md:text-base"
      >
        <option value="" disabled>
          {current?.name ?? t('recordings.recordPanel.consoleUsb')}
        </option>
        {inputs.map((device) => (
          <option key={device.id} value={device.id}>
            {t('recordings.settings.deviceInputs', {
              name: device.name,
              count: device.inputs,
            })}
          </option>
        ))}
      </select>
      <p className="text-xs text-fg-hint">
        {choose.isSuccess
          ? t('recordings.settings.soundCardSaved')
          : t('recordings.settings.soundCardHint')}
      </p>
      <ToolError error={devices.error ?? choose.error} />
    </div>
  )
}
