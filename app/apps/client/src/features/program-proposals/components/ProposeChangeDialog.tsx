import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useEffectOnChange } from '~/hooks/useEffectOnChange'
import { ConfirmModal } from '~/ui/modal'
import { PROGRAM_PROPOSAL_NOTE_MAX, type ProgramChangeInput } from '../types'
import { changeSummary } from '../utils/changeSummary'

const FIELD_CLASS =
  'mt-1.5 w-full rounded-[10px] bg-field px-3 py-2 text-base text-fg placeholder:text-fg-hint focus:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-focus lg:text-sm'

interface ProposeChangeDialogProps {
  change: ProgramChangeInput | null
  isPending: boolean
  onSend: (note: string) => void
  onCancel: () => void
}

/** The change about to be proposed, in a sentence, and a note for the lead. */
export function ProposeChangeDialog({
  change,
  isPending,
  onSend,
  onCancel,
}: ProposeChangeDialogProps) {
  const { t } = useTranslation('schedules')
  const [note, setNote] = useState('')
  useEffectOnChange(() => {
    if (change) setNote('')
  }, [change])

  return (
    <ConfirmModal
      isOpen={!!change}
      title={t('proposals.dialog.title')}
      message={change ? changeSummary(t, change) : ''}
      confirmLabel={t('proposals.dialog.send')}
      onConfirm={() => onSend(note)}
      onCancel={onCancel}
      isLoading={isPending}
      testId="propose-change-dialog"
    >
      <label className="block text-sm text-fg-label">
        {t('proposals.dialog.note')}
        <input
          type="text"
          value={note}
          maxLength={PROGRAM_PROPOSAL_NOTE_MAX}
          onChange={(e) => setNote(e.target.value)}
          placeholder={t('proposals.dialog.notePlaceholder')}
          className={FIELD_CLASS}
          data-testid="propose-change-note"
        />
      </label>
    </ConfirmModal>
  )
}
