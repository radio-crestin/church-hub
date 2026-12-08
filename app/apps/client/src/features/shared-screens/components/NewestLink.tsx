import { useTranslation } from 'react-i18next'

import { useQRCode } from '~/features/users/hooks'
import { SharedScreenUrl } from './SharedScreenUrl'

/** The newest link: its QR code to scan from here, the link to copy or open. */
export function NewestLink({ url }: { url: string }) {
  const { t } = useTranslation('settings')
  const { qrDataUrl } = useQRCode(url)

  return (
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
  )
}
