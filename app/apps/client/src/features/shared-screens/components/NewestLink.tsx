import { useTranslation } from 'react-i18next'

import { useQRCode } from '~/features/users/hooks'
import { SwitchRow } from '~/ui/switch/SwitchRow'
import { useToast } from '~/ui/toast'
import { createLogger } from '~/utils/logger'
import { SharedScreenUrl } from './SharedScreenUrl'
import { useShareQr } from '../hooks/useShareQr'

const logger = createLogger('shared-screens')

interface NewestLinkProps {
  url: string
  screenId: number
  screenName: string
}

/**
 * The newest link: its QR code to scan from here, the link to copy or open,
 * and the switch that puts the QR code on the screen itself.
 */
export function NewestLink({ url, screenId, screenName }: NewestLinkProps) {
  const { t } = useTranslation('settings')
  const { showToast } = useToast()
  const { qrDataUrl } = useQRCode(url)
  const qr = useShareQr(screenId)

  const showOnScreen = async (shown: boolean) => {
    try {
      await qr.toggle.mutateAsync(shown)
    } catch (error) {
      logger.error('QR code not shown on the screen', error)
      showToast(t('sections.screens.share.qrError'), 'error')
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
        {qrDataUrl ? (
          <img
            src={qrDataUrl}
            alt={t('sections.screens.share.qrAlt')}
            className="size-32 shrink-0 rounded-lg bg-white"
          />
        ) : (
          <div className="size-32 shrink-0 rounded-lg bg-field" />
        )}
        <div className="flex w-full min-w-0 flex-col gap-2">
          <h3 className="text-sm font-medium text-fg">
            {t('sections.screens.share.newest')}
          </h3>
          <SharedScreenUrl url={url} />
        </div>
      </div>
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
