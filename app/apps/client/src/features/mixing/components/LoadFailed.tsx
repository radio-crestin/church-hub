import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'

interface LoadFailedProps {
  message: string
  onRetry: () => void
  testId?: string
}

/** A list or comparison that couldn't be read: says so, with Try again, so a failure never reads as "nothing here". */
export function LoadFailed({ message, onRetry, testId }: LoadFailedProps) {
  const { t } = useTranslation('common')
  return (
    <div data-testid={testId} className="flex items-center gap-2 px-1">
      <p className="min-w-0 flex-1 text-sm text-fg-label">{message}</p>
      <Button
        variant="ghost"
        size="sm"
        onClick={onRetry}
        className="max-md:h-11"
      >
        {t('buttons.retry')}
      </Button>
    </div>
  )
}
