import { useTranslation } from 'react-i18next'

import { Select } from '~/ui/select'
import type { CameraSettings, CaptureDevice, CaptureDevices } from '../../types'
import { SettingField } from '../settings-page/SettingField'
import { SettingFieldRow } from '../settings-page/SettingFieldRow'

interface DevicePickersProps {
  camera: CameraSettings
  devices: CaptureDevices | undefined
  locked: boolean
  onChange: (change: Partial<CameraSettings>) => void
}

const nameOf = (devices: CaptureDevice[] = [], id: string) =>
  devices.find((device) => device.id === id)?.name ?? null

/** The camera and the microphone to stream, as this computer lists them. */
export function DevicePickers({
  camera,
  devices,
  locked,
  onChange,
}: DevicePickersProps) {
  const { t } = useTranslation('livestream')
  const noCamera = devices?.video.length === 0
  /** The devices here now, and the chosen one when it is unplugged. */
  const toOptions = (
    listed: CaptureDevice[] | undefined,
    chosen: string | null,
    chosenName: string | null,
  ) => {
    const options = (listed ?? []).map(({ id, name }) => ({
      value: id,
      label: name,
    }))
    if (!listed || !chosen || chosen === 'none' || nameOf(listed, chosen))
      return options
    const label = chosenName
      ? t('sourceSettings.camera.notConnected', { name: chosenName })
      : t('sourceSettings.camera.chosenNotConnected')
    return [...options, { value: chosen, label }]
  }

  return (
    <SettingFieldRow>
      <SettingField label={t('sourceSettings.camera.video')}>
        {(id) => (
          <Select
            id={id}
            testId="camera-video-device"
            disabled={locked}
            value={camera.videoDevice ?? ''}
            options={[
              {
                value: '',
                label: noCamera
                  ? t('sourceSettings.camera.noCamera')
                  : t('sourceSettings.camera.firstCamera'),
              },
              ...toOptions(
                devices?.video,
                camera.videoDevice,
                camera.videoDeviceName,
              ),
            ]}
            onChange={(value) =>
              onChange({
                videoDevice: value || null,
                videoDeviceName: nameOf(devices?.video, value),
              })
            }
          />
        )}
      </SettingField>
      <SettingField label={t('sourceSettings.camera.audio')}>
        {(id) => (
          <Select
            id={id}
            testId="camera-audio-device"
            disabled={locked}
            value={camera.audioDevice ?? ''}
            options={[
              { value: '', label: t('sourceSettings.camera.firstMicrophone') },
              { value: 'none', label: t('sourceSettings.camera.noSound') },
              ...toOptions(
                devices?.audio,
                camera.audioDevice,
                camera.audioDeviceName,
              ),
            ]}
            onChange={(value) =>
              onChange({
                audioDevice: value || null,
                audioDeviceName: nameOf(devices?.audio, value),
              })
            }
          />
        )}
      </SettingField>
    </SettingFieldRow>
  )
}
