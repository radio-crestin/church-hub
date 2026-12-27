import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useEffectOnChange } from '~/hooks/useEffectOnChange'
import { Select, type SelectOption } from '~/ui/select'
import type { BibleTranslation } from '../types'

interface AddTranslationModalProps {
  isOpen: boolean
  availableTranslations: BibleTranslation[]
  onSubmit: (translationId: number) => void
  onClose: () => void
}

export function AddTranslationModal({
  isOpen,
  availableTranslations,
  onSubmit,
  onClose,
}: AddTranslationModalProps) {
  const { t } = useTranslation('settings')
  const dialogRef = useRef<HTMLDialogElement>(null)
  const mouseDownTargetRef = useRef<EventTarget | null>(null)
  const [selectedId, setSelectedId] = useState<number | null>(null)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return

    if (isOpen) {
      dialog.showModal()
    } else {
      dialog.close()
    }
  }, [isOpen])

  useEffectOnChange(() => {
    if (isOpen) setSelectedId(null)
  }, [isOpen])

  const options: SelectOption<number | string>[] = useMemo(
    () =>
      availableTranslations.map((trans) => ({
        value: trans.id,
        label: `${trans.name} (${trans.abbreviation})`,
      })),
    [availableTranslations],
  )

  const handleSubmit = () => {
    if (selectedId !== null) {
      onSubmit(selectedId)
      onClose()
    }
  }

  const handleBackdropMouseDown = (e: React.MouseEvent<HTMLDialogElement>) => {
    mouseDownTargetRef.current = e.target
  }

  const handleBackdropClick = (e: React.MouseEvent<HTMLDialogElement>) => {
    if (
      e.target === dialogRef.current &&
      mouseDownTargetRef.current === dialogRef.current
    ) {
      onClose()
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="fixed inset-0 m-auto p-0 rounded-lg shadow-xl backdrop:bg-black/50 bg-panel"
      onClose={onClose}
      onMouseDown={handleBackdropMouseDown}
      onClick={handleBackdropClick}
    >
      <div className="p-6 min-w-[350px] max-w-md">
        <h2 className="text-base font-semibold text-fg mb-4">
          {t('sections.bible.modals.add.title')}
        </h2>

        <div className="space-y-4 mb-6">
          <div>
            <label className="block text-sm font-medium text-fg-body mb-2">
              {t('sections.bible.modals.add.selectLabel')}
            </label>
            <Select
              options={options}
              value={selectedId}
              onChange={(val) => setSelectedId(val as number | null)}
              placeholder={t('sections.bible.modals.add.selectLabel')}
            />
          </div>
        </div>

        <div className="flex justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-3.5 text-sm font-medium text-fg-body hover:bg-hover rounded-lg transition-colors"
          >
            {t('common:buttons.cancel', { defaultValue: 'Cancel' })}
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={selectedId === null}
            className="h-9 px-3.5 text-sm bg-primary hover:bg-indigo-700 disabled:bg-line-strong disabled:cursor-not-allowed text-white rounded-lg font-medium transition-colors"
          >
            {t('sections.bible.modals.add.submit')}
          </button>
        </div>
      </div>
    </dialog>
  )
}
