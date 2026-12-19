import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'

interface CustomUiHeldProps {
  title: string
  onLoad: () => void
}

/** An agent-made component that froze the app last time: it loads only when tapped. */
export function CustomUiHeld({ title, onLoad }: CustomUiHeldProps) {
  const { t } = useTranslation('questionUi')
  return (
    <div
      data-testid="question-ui-custom-held"
      className="flex flex-col items-start gap-2 rounded-lg border border-line bg-field p-3"
    >
      <p className="text-sm font-medium text-fg">{title}</p>
      <p className="text-sm text-fg-label">{t('custom.held')}</p>
      <Button
        size="sm"
        variant="outline"
        className="w-fit max-md:h-11"
        data-testid="question-ui-custom-load"
        onClick={onLoad}
      >
        {t('custom.load')}
      </Button>
    </div>
  )
}
