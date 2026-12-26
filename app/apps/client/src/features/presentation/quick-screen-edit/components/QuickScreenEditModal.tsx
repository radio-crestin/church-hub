import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ConfirmModal } from '~/ui/modal/ConfirmModal'
import { QuickScreenEditor } from './QuickScreenEditor'
import type { QuickScreenEditRequest } from '../types'

interface QuickScreenEditModalProps {
  request: QuickScreenEditRequest
  onClose: () => void
}

/**
 * The screen editor over the page, on the slide a preview shows. A modal
 * dialog, so the page's presenting keys stay out of it. Closing it (its X,
 * Escape, a click outside) asks first when there are unsaved changes.
 */
export default function QuickScreenEditModal({
  request,
  onClose,
}: QuickScreenEditModalProps) {
  const { t } = useTranslation('presentation')
  const dialogRef = useRef<HTMLDialogElement>(null)
  const pressStartRef = useRef<EventTarget | null>(null)
  // A ref, not state: a close asked for before the next render, on a busy
  // page, must already know of the change.
  const isDirtyRef = useRef(false)
  const onDirtyChange = useCallback((isDirty: boolean) => {
    isDirtyRef.current = isDirty
  }, [])
  const [isShown, setIsShown] = useState(false)
  const [isAsking, setIsAsking] = useState(false)

  // The editor mounts once the dialog is open: opening it moves the focus.
  useLayoutEffect(() => {
    const dialog = dialogRef.current
    if (dialog && !dialog.open) dialog.showModal()
    setIsShown(true)
  }, [])

  const requestClose = () =>
    isDirtyRef.current ? setIsAsking(true) : onClose()

  return (
    <>
      <dialog
        ref={dialogRef}
        data-testid="quick-screen-edit"
        aria-label={t('quickScreenEdit.title')}
        onCancel={(event) => {
          event.preventDefault()
          requestClose()
        }}
        // Escape is answered here: a browser closes a dialog by itself on a
        // second Escape in a row, whatever its cancel event said.
        onKeyDown={(event) => {
          event.stopPropagation()
          if (event.key !== 'Escape' || event.defaultPrevented) return
          event.preventDefault()
          requestClose()
        }}
        onMouseDown={(event) => {
          pressStartRef.current = event.target
        }}
        onClick={(event) => {
          // Only a press that starts and ends on the backdrop closes it.
          const onBackdrop =
            event.target === dialogRef.current &&
            pressStartRef.current === dialogRef.current
          if (onBackdrop) requestClose()
        }}
        className="fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none overflow-hidden bg-app p-0 text-fg backdrop:bg-black/50 md:m-auto md:h-[calc(100dvh-3rem)] md:w-[calc(100vw-3rem)] md:rounded-xl md:border md:border-line md:shadow-popover"
      >
        <div className="h-full pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
          {isShown && (
            <QuickScreenEditor
              request={request}
              onDirtyChange={onDirtyChange}
              onClose={requestClose}
            />
          )}
        </div>
      </dialog>
      <ConfirmModal
        isOpen={isAsking}
        testId="quick-screen-edit-discard"
        title={t('quickScreenEdit.discard.title')}
        message={t('quickScreenEdit.discard.message')}
        confirmLabel={t('quickScreenEdit.discard.confirm')}
        cancelLabel={t('quickScreenEdit.discard.cancel')}
        variant="danger"
        onConfirm={onClose}
        onCancel={() => setIsAsking(false)}
      />
    </>
  )
}
