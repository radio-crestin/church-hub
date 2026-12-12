import { History } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { SettingsSection } from '~/features/settings/components/SettingsSection'
import { CopyValue } from '../../components/settings-page/CopyValue'
import { useHlsConfig } from '../hooks/useHlsConfig'
import { useHlsStatus } from '../hooks/useHlsStatus'

/** The HLS URL of the stream running now, or of the last one with video. */
export function HlsLastStreamSection() {
  const { t } = useTranslation('livestream')
  const { config } = useHlsConfig()
  const status = useHlsStatus()
  const url = status?.hlsUrl ?? config?.lastHlsUrl ?? null

  return (
    <SettingsSection
      title={t('hls.lastStream.title')}
      description={t('hls.lastStream.description')}
      icon={History}
      testId="hls-settings-last-stream"
    >
      {url ? (
        <CopyValue label={t('hls.hlsLabel')} value={url} />
      ) : (
        <p className="text-sm text-fg-hint">{t('hls.lastStream.none')}</p>
      )}
    </SettingsSection>
  )
}
