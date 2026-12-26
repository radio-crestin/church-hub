import { Share } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button/Button'
import { createLogger } from '~/utils/logger'
import { CopyButton } from '../components/CopyButton'

const logger = createLogger('church-videos')

/** The phone's share sheet for a link; where there is none, a copy of it. */
export function ShareButton({ url, title }: { url: string; title: string }) {
  const { t } = useTranslation('videos')
  if (!navigator.share) {
    return (
      <CopyButton value={url} testId="video-share">
        {t('copyLink')}
      </CopyButton>
    )
  }
  const share = () =>
    navigator.share({ url, title }).catch((error: unknown) => {
      // Closing the sheet is an answer, not a failure.
      if (error instanceof DOMException && error.name === 'AbortError') return
      logger.warn('Not shared', error)
    })
  return (
    <Button type="button" size="sm" onClick={share} data-testid="video-share">
      <Share size={16} strokeWidth={1.5} aria-hidden />
      {t('share')}
    </Button>
  )
}
