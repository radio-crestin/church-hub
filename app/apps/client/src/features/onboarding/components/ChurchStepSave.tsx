import { useIsMutating } from '@tanstack/react-query'
import { Loader2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { CHURCH_FORM_ID, CHURCH_SAVE_KEY } from '../constants'

/** The church step's "Save and continue" in the footer: it submits the step's form. */
export function ChurchStepSave() {
  const { t } = useTranslation('onboarding')
  const saving = useIsMutating({ mutationKey: CHURCH_SAVE_KEY }) > 0

  return (
    <Button
      type="submit"
      form={CHURCH_FORM_ID}
      disabled={saving}
      data-testid="onboarding-church-save"
    >
      {saving && <Loader2 className="h-4 w-4 animate-spin" />}
      {t('church.save')}
    </Button>
  )
}
