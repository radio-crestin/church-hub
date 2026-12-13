import { useTranslation } from 'react-i18next'

import { NativeSelect } from '~/ui/select'
import type { CameraSettings, CaptureDevice, CaptureDevices } from '../../types'
import { SettingField } from '../settings-page/SettingField'
import { SettingFieldRow } from '../settings-page/SettingFieldRow'

interface DevicePickersProps {
  camera: CameraSettings
  devices: CaptureDevices | undefined
  locked: boolean
  onChange: (change: Partial<CameraSettings>) => void
}

const toOptions = (devices: CaptureDevice[] = []) =>
  devices.map(({ id, name }) => ({ value: id, label: name }))

/** The camera and the microphone to stream, as this computer lists them. */
export function DevicePickers({
  camera,
  devices,
  locked,
  onChange,
}: DevicePickersProps) {
  const { t } = useTranslation('livestream')
  const noCamera = devices?.video.length === 0

  return (
    <SettingFieldRow>
      <SettingField label={t('sourceSettings.camera.video')}>
        {(id) => (
          <NativeSelect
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
              ...toOptions(devices?.video),
            ]}
            onChange={(value) => onChange({ videoDevice: value || null })}
          />
        )}
      </SettingField>
      <SettingField label={t('sourceSettings.camera.audio')}>
        {(id) => (
          <NativeSelect
            id={id}
            testId="camera-audio-device"
            disabled={locked}
            value={camera.audioDevice ?? ''}
            options={[
              { value: '', label: t('sourceSettings.camera.firstMicrophone') },
              { value: 'none', label: t('sourceSettings.camera.noSound') },
              ...toOptions(devices?.audio),
            ]}
            onChange={(value) => onChange({ audioDevice: value || null })}
          />
        )}
      </SettingField>
    </SettingFieldRow>
  )
}
