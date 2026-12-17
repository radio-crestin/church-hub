import { Copy } from 'lucide-react'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { LanLinkGate } from '~/features/lan-access'
import { useQRCode } from '~/features/users/hooks'
import { Button } from '~/ui/button'
import { Select } from '~/ui/select'
import { useToast } from '~/ui/toast'
import { createLogger } from '~/utils/logger'
import type { GuestLinkUrl } from '../utils/guestLinkUrls'

const logger = createLogger('chat')

/**
 * A guest link just made, shown once: as text and a QR code, over the
 * internet (from anywhere) or by one of the computer's addresses on the
 * church network.
 */
export function ChatLinkShown({ urls }: { urls: GuestLinkUrl[] }) {
  const { t } = useTranslation('chat')
  const { showToast } = useToast()
  const id = useId()
  const [way, setWay] = useState(urls[0]?.way ?? '')
  const url = urls.find((choice) => choice.way === way)?.url ?? null
  const { qrDataUrl } = useQRCode(url)

  const copy = async () => {
    if (!url) return
    try {
      await navigator.clipboard.writeText(url)
      showToast(t('link.copied'), 'success')
    } catch (error) {
      logger.warn('Guest link not copied', error)
      showToast(t('link.copyError'), 'error')
    }
  }

  if (!url) {
    return <p className="text-sm text-fg">{t('link.unreachable')}</p>
  }
  return (
    <div className="flex flex-col gap-3">
      {!urls.some((choice) => choice.way === 'internet') && (
        <p
          className="text-sm text-fg-label"
          data-testid="chat-link-internet-off"
        >
          {t('link.internetOff')}
        </p>
      )}
      {urls.length > 1 && (
        <div className="flex flex-col gap-1.5">
          <label htmlFor={id} className="text-sm text-fg-label">
            {t('link.way')}
          </label>
          <Select
            id={id}
            value={way}
            onChange={setWay}
            testId="chat-link-way"
            options={urls.map((choice) => ({
              value: choice.way,
              label:
                choice.way === 'internet'
                  ? t('link.internet')
                  : t('link.network', { address: choice.way }),
            }))}
          />
        </div>
      )}
      <LanLinkGate
        active={way !== 'internet'}
        anywhere={urls.some((choice) => choice.way === 'internet')}
      >
        {qrDataUrl && (
          <img
            src={qrDataUrl}
            alt={t('link.qrAlt')}
            className="h-40 w-40 self-center rounded-lg bg-white"
          />
        )}
        <div className="flex gap-2">
          <input
            readOnly
            value={url}
            aria-label={t('link.urlLabel')}
            data-testid="chat-link-url"
            onFocus={(event) => event.currentTarget.select()}
            className="h-9 min-w-0 flex-1 rounded-lg border border-line bg-field px-3 text-sm text-fg"
          />
          <Button variant="secondary" onClick={copy}>
            <Copy size={16} strokeWidth={1.5} />
            {t('link.copy')}
          </Button>
        </div>
      </LanLinkGate>
      <p className="text-xs text-fg-hint">{t('link.shownOnce')}</p>
    </div>
  )
}
