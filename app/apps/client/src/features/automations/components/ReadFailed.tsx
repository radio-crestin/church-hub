import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'

interface ReadFailedProps {
  text: string
  onRetry: () => void
}

/** Says that a part of the page couldn't be read, with a way to try again. */
export function ReadFailed({ text, onRetry }: ReadFailedProps) {
  const { t } = useTranslation('automations')
  return (
    <div role="alert" className="flex flex-col items-start gap-3 py-4">
      <p className="text-sm text-fg">{text}</p>
      <Button variant="secondary" size="sm" onClick={onRetry}>
        {t('retry')}
      </Button>
    </div>
  )
}
