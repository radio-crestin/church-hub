import { useTranslation } from 'react-i18next'

import { LinkWithQr } from './LinkWithQr'
import { ScreenQrSwitch } from './ScreenQrSwitch'
import type { SharedScreenInfo } from '../types'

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
  return (
    <div className="flex flex-col gap-4">
      <LinkWithQr
        url={link.url}
        label={t('sections.screens.share.linkLabel')}
        qrAlt={t('sections.screens.share.qrAlt')}
        testId="share-screen-url"
      />
      <ScreenQrSwitch screenId={link.screenId} screenName={screenName} />
    </div>
  )
}
