import { Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { HeaderIconButton } from '~/ui/button'
import { ConfirmModal } from '~/ui/modal'
import { useRemoveMixerAutomation } from '../../hooks/useRemoveMixerAutomation'

interface DeleteAutomationProps {
  id: number
  onDeleted: () => void
}

/** Deletes a mixer automation, after asking. */
export function DeleteAutomation({ id, onDeleted }: DeleteAutomationProps) {
  const { t } = useTranslation('automations')
  const [asking, setAsking] = useState(false)
  const remove = useRemoveMixerAutomation()
  return (
    <>
      <HeaderIconButton
        label={t('editor.remove')}
        onClick={() => setAsking(true)}
        data-testid="automation-delete"
      >
        <Trash2 aria-hidden strokeWidth={1.5} className="h-4 w-4" />
      </HeaderIconButton>
      <ConfirmModal
        isOpen={asking}
        title={t('editor.removeTitle')}
        message={t('editor.removeText')}
        confirmLabel={t('editor.remove')}
        variant="danger"
        isLoading={remove.isPending}
        onCancel={() => setAsking(false)}
        onConfirm={() => remove.mutate(id, { onSuccess: onDeleted })}
        testId="automation-delete-confirm"
      />
    </>
  )
}
