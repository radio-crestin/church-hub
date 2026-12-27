import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'

interface SaveButtonsProps {
  /** Whether the automation being changed is on; null for a new one. */
  wasOn: boolean | null
  ready: boolean
  onSave: (enabled: boolean) => void
}

/** Saves the automation. A new one, or one that is off, runs only when the person says so. */
export function SaveButtons({ wasOn, ready, onSave }: SaveButtonsProps) {
  const { t } = useTranslation('automations')
  if (wasOn) {
    return (
      <Button
        disabled={!ready}
        onClick={() => onSave(true)}
        className="max-md:flex-1"
        data-testid="automation-save"
      >
        {t('editor.save')}
      </Button>
    )
  }
  return (
    <>
      <Button
        variant="raised"
        disabled={!ready}
        onClick={() => onSave(false)}
        className="max-md:flex-1"
        data-testid="automation-save-off"
      >
        {t('editor.saveOff')}
      </Button>
      <Button
        disabled={!ready}
        onClick={() => onSave(true)}
        className="max-md:flex-1"
        data-testid="automation-save-on"
      >
        {t('editor.saveOn')}
      </Button>
    </>
  )
}
