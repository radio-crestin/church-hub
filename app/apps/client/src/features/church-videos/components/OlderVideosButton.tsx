import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button/Button'

interface OlderVideosButtonProps {
  onClick: () => void
  isLoading: boolean
  hasFailed: boolean
}

/** Under a list of videos that has older ones: the next few of them. */
export function OlderVideosButton({
  onClick,
  isLoading,
  hasFailed,
}: OlderVideosButtonProps) {
  const { t } = useTranslation('videos')
  return (
    <div className="flex flex-col items-center gap-2 py-6">
      <Button
        type="button"
        variant="raised"
        onClick={onClick}
        disabled={isLoading}
        data-testid="videos-older"
      >
        {isLoading ? t('loading') : t('older.show')}
      </Button>
      {hasFailed && (
        <p role="alert" className="text-sm text-danger">
          {t('older.failed')}
        </p>
      )}
    </div>
  )
}
