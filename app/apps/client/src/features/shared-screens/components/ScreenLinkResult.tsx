import { useTranslation } from 'react-i18next'

import { SwitchRow } from '~/ui/switch/SwitchRow'
import { useToast } from '~/ui/toast'
import { createLogger } from '~/utils/logger'
import { LinkWithQr } from './LinkWithQr'
import { useShareQr } from '../hooks/useShareQr'
import type { SharedScreenInfo } from '../types'

const logger = createLogger('shared-screens')

interface ScreenLinkResultProps {
  link: SharedScreenInfo
  screenName: string
}

/**
 * The link just made: its QR code and address to copy or open, and the
 * switch that puts the QR code on the screen itself.
 */
export function ScreenLinkResult({ link, screenName }: ScreenLinkResultProps) {
  const { t } = useTranslation('settings')
  const { showToast } = useToast()
  const qr = useShareQr(link.screenId)

  const showOnScreen = async (shown: boolean) => {
    try {
      await qr.toggle.mutateAsync(shown)
    } catch (error) {
      logger.error('QR code not shown on the screen', error)
      showToast(t('sections.screens.share.qrError'), 'error')
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <LinkWithQr
        url={link.url}
        label={t('sections.screens.share.linkLabel')}
        qrAlt={t('sections.screens.share.qrAlt')}
        testId="share-screen-url"
      />
      <SwitchRow
        label={t('sections.screens.share.showQr', { name: screenName })}
        description={t('sections.screens.share.showQrHint')}
        checked={qr.shown}
        onCheckedChange={(shown) => void showOnScreen(shown)}
        disabled={qr.toggle.isPending}
        testId="share-screen-qr-toggle"
      />
    </div>
  )
}
