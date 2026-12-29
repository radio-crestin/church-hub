import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { planText } from '../../utils/planText'
import { useHostFxAction } from '../hooks/useHostFxAction'
import { useHostFxSettings } from '../hooks/useHostFxSettings'
import { useVoiceIsolator } from '../hooks/useVoiceIsolator'
import { hostFxErrorText } from '../utils/hostFxErrorText'

/**
 * Under the voice isolator in "Add an effect", and in Settings: its model and ONNX Runtime aren't
 * part of the app, so until an administrator downloads them (233 MB) the
 * voice passes through it untouched.
 */
export function VoiceIsolatorFiles() {
  const { t } = useTranslation('mixing')
  const settings = useHostFxSettings()
  const status = useVoiceIsolator()
  const install = useHostFxAction<{ install: true }>('host_fx_voice_isolator')
  const files = status.data
  if (!files || files.installed) return null

  const text = !files.available
    ? t('hostFx.voiceIsolator.unavailable')
    : files.installing
      ? t('hostFx.voiceIsolator.downloading')
      : t('hostFx.voiceIsolator.needsFiles')
  const error = install.error
    ? hostFxErrorText(install.error, t)
    : files.said
      ? planText(files.said, t)
      : files.error && t('hostFx.voiceIsolator.failed', { error: files.error })

  return (
    <div className="px-2 pt-1 pb-2" data-testid="hostfx-voice-isolator-files">
      <p className="text-xs text-fg-hint">{text}</p>
      {error && <p className="mt-1 text-xs text-fg-label">{error}</p>}
      {files.available &&
        !files.installing &&
        (settings.data?.canAllow ? (
          <Button
            size="sm"
            variant="ghost"
            className="mt-1 max-md:h-11"
            disabled={install.isPending}
            onClick={() => install.mutate({ install: true })}
            data-testid="hostfx-voice-isolator-download"
          >
            {t('hostFx.voiceIsolator.download')}
          </Button>
        ) : (
          <p className="mt-1 text-xs text-fg-hint">
            {t('hostFx.voiceIsolator.askAdmin')}
          </p>
        ))}
    </div>
  )
}
