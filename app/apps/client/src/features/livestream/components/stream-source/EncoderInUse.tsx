import { useTranslation } from 'react-i18next'

import { ENCODER_NAMES } from './encoderNames'
import { useVideoEncoder } from '../../hooks'
import { SettingField } from '../settings-page/SettingField'

/** The video encoder the camera source uses here: hardware when it can. */
export function EncoderInUse() {
  const { t } = useTranslation('livestream')
  const { encoder, error } = useVideoEncoder(true)

  const text = encoder
    ? t(
        encoder.hardware
          ? 'sourceSettings.camera.encoderHardware'
          : 'sourceSettings.camera.encoderSoftware',
        { name: ENCODER_NAMES[encoder.encoder] },
      )
    : (error?.message ?? t('sourceSettings.camera.encoderChecking'))

  return (
    <SettingField label={t('sourceSettings.camera.encoder')}>
      {() => (
        <p
          className="text-sm text-fg-body"
          data-testid="video-encoder"
          data-encoder={encoder?.encoder}
        >
          {text}
        </p>
      )}
    </SettingField>
  )
}
