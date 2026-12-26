import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button/Button'
import { useDownloadMovingBackground } from '../hooks/useDownloadMovingBackground'
import { useMovingBackground } from '../hooks/useMovingBackground'

/**
 * Brings a theme's moving background to the church PC before it is needed,
 * or tries again one that failed. Nothing when there is nothing to do.
 */
export function MovingBackgroundDownloadButton({
  name,
}: {
  name: string | null
}) {
  const { t } = useTranslation('presentation')
  const download = useDownloadMovingBackground()
  const status = useMovingBackground(name)?.status
  if (!name || (status !== 'online' && status !== 'failed')) return null

  return (
    <Button
      variant="ghost"
      size="sm"
      onClick={() => download(name)}
      data-testid="moving-background-download"
    >
      {t(
        status === 'failed'
          ? 'templates.moving.tryAgain'
          : 'templates.moving.download',
      )}
    </Button>
  )
}
