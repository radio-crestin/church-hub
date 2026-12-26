import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'

interface GoBackButtonProps {
  /** What it goes back to: "Marker 2". */
  name: string
  disabled: boolean
  onClick: () => void
}

/** "Go back here" on a snapshot or a marker. */
export function GoBackButton({ name, disabled, onClick }: GoBackButtonProps) {
  const { t } = useTranslation('mixing')
  return (
    <Button
      variant="ghost"
      size="sm"
      disabled={disabled}
      onClick={onClick}
      aria-label={t('changes.goBackTo', { name })}
      data-testid="mixing-log-go-back"
      className="shrink-0 max-md:h-11"
    >
      {t('changes.goBack')}
    </Button>
  )
}
