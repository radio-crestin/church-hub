import { RefreshCw, Video } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { SettingsSection } from '~/features/settings/components/SettingsSection'
import { useEffectOnChange } from '~/hooks/useEffectOnChange'
import { HeaderIconButton } from '~/ui/button'
import { Input } from '~/ui/input'
import { Select } from '~/ui/select'
import { DevicePickers } from './DevicePickers'
import { EncoderInUse } from './EncoderInUse'
import { FieldError } from './FieldError'
import { SaveError } from './SaveError'
import { wholeNumberIn } from './wholeNumberIn'
import { useCaptureDevices, useStreamSourceConfig } from '../../hooks'
import type { CameraSettings, StreamSourceConfig } from '../../types'
import { SettingField } from '../settings-page/SettingField'
import { SettingFieldRow } from '../settings-page/SettingFieldRow'

const RESOLUTIONS = [
  { value: '720p', label: '720p (1280 × 720)' },
  { value: '1080p', label: '1080p (1920 × 1080)' },
] as const
const AUDIO_BITRATES = ['96', '128', '160', '192'] as const
const USUAL_BITRATE = { '720p': 2500, '1080p': 4500 } as const

interface CameraSourceSectionProps {
  config: StreamSourceConfig
  locked: boolean
}

/**
 * "Camera": the camera and microphone this computer streams, the picture's
 * size, rate and bit rates, and the encoder it runs on.
 */
export function CameraSourceSection({
  config,
  locked,
}: CameraSourceSectionProps) {
  const { t } = useTranslation('livestream')
  const { update, updateError } = useStreamSourceConfig()
  const { devices, isFetching, error, refresh } = useCaptureDevices(true)
  const { camera } = config
  const [videoBitrate, setVideoBitrate] = useState(
    String(camera.videoBitrateKbps),
  )
  const [bitrateError, setBitrateError] = useState<string | null>(null)
  useEffectOnChange(
    () => setVideoBitrate(String(camera.videoBitrateKbps)),
    [camera.videoBitrateKbps],
  )

  const change = (next: Partial<CameraSettings>, onError?: () => void) => {
    if (!locked) update({ camera: next }, { onError })
  }
  const saveVideoBitrate = () => {
    const value = wholeNumberIn(videoBitrate, 500, 20000)
    const saved = String(camera.videoBitrateKbps)
    setBitrateError(
      value === null ? t('sourceSettings.camera.videoBitrateInvalid') : null,
    )
    if (value === null) setVideoBitrate(saved)
    else if (value !== camera.videoBitrateKbps)
      change({ videoBitrateKbps: value }, () => setVideoBitrate(saved))
  }
  // A bitrate left at one size's usual value follows the size.
  const changeResolution = (resolution: CameraSettings['resolution']) => {
    const usual = camera.videoBitrateKbps === USUAL_BITRATE[camera.resolution]
    change({
      resolution,
      ...(usual && { videoBitrateKbps: USUAL_BITRATE[resolution] }),
    })
  }

  return (
    <SettingsSection
      title={t('sourceSettings.camera.title')}
      description={t('sourceSettings.camera.description')}
      icon={Video}
      testId="stream-source-camera-settings"
      actions={
        <HeaderIconButton
          label={t('sourceSettings.camera.refresh')}
          onClick={() => refresh()}
          disabled={isFetching}
        >
          <RefreshCw size={16} strokeWidth={1.5} />
        </HeaderIconButton>
      }
    >
      <DevicePickers
        camera={camera}
        devices={devices}
        locked={locked}
        onChange={change}
      />
      {error && (
        <p role="alert" className="text-xs font-medium text-fg">
          {t('sourceSettings.camera.devicesFailed', { error: error.message })}
        </p>
      )}
      <SettingFieldRow>
        <SettingField label={t('sourceSettings.camera.resolution')}>
          {(id) => (
            <Select
              id={id}
              testId="camera-resolution"
              disabled={locked}
              value={camera.resolution}
              options={RESOLUTIONS}
              onChange={changeResolution}
            />
          )}
        </SettingField>
        <SettingField label={t('sourceSettings.camera.fps')}>
          {(id) => (
            <Select
              id={id}
              testId="camera-fps"
              disabled={locked}
              value={String(camera.fps) as '25' | '30'}
              options={(['25', '30'] as const).map((fps) => ({
                value: fps,
                label: t('sourceSettings.camera.fpsValue', { fps }),
              }))}
              onChange={(fps) => change({ fps: Number(fps) as 25 | 30 })}
            />
          )}
        </SettingField>
      </SettingFieldRow>
      <SettingFieldRow>
        <SettingField label={t('sourceSettings.camera.videoBitrate')}>
          {(id) => (
            <>
              <Input
                id={id}
                type="number"
                inputMode="numeric"
                min={500}
                max={20000}
                value={videoBitrate}
                readOnly={locked}
                onChange={(e) => setVideoBitrate(e.target.value)}
                onBlur={saveVideoBitrate}
                className="read-only:cursor-not-allowed read-only:text-fg-hint"
                data-testid="camera-video-bitrate"
              />
              <FieldError message={bitrateError} />
              <p className="mt-1 text-xs text-fg-hint">
                {t('sourceSettings.camera.videoBitrateHint')}
              </p>
            </>
          )}
        </SettingField>
        <SettingField label={t('sourceSettings.camera.audioBitrate')}>
          {(id) => (
            <Select
              id={id}
              testId="camera-audio-bitrate"
              disabled={locked}
              value={
                String(
                  camera.audioBitrateKbps,
                ) as (typeof AUDIO_BITRATES)[number]
              }
              options={AUDIO_BITRATES.map((value) => ({ value, label: value }))}
              onChange={(value) => change({ audioBitrateKbps: Number(value) })}
            />
          )}
        </SettingField>
      </SettingFieldRow>
      <SaveError error={updateError} />
      <EncoderInUse />
    </SettingsSection>
  )
}
