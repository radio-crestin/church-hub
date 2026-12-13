import { useTranslation } from 'react-i18next'

import { SwitchRow } from '~/ui/switch/SwitchRow'
import { useToast } from '~/ui/toast'
import { createLogger } from '~/utils/logger'
import { useShareQr } from '../hooks/useShareQr'

const logger = createLogger('shared-screens')

interface ScreenQrSwitchProps {
  screenId: number
  screenName: string
}

/** Puts the screen's newest live link on the screen itself as a QR code, or takes it off. */
export function ScreenQrSwitch({ screenId, screenName }: ScreenQrSwitchProps) {
  const { t } = useTranslation('settings')
  const { showToast } = useToast()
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
    <SwitchRow
      label={t('sections.screens.share.showQr', { name: screenName })}
      description={t('sections.screens.share.showQrHint')}
      checked={qr.shown}
      onCheckedChange={(shown) => void showOnScreen(shown)}
      disabled={qr.toggle.isPending}
      testId="share-screen-qr-toggle"
    />
  )
}
