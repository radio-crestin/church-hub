import { isAdministrator } from '@church-hub/permissions'
import { X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ConfirmModal } from '~/ui/modal/ConfirmModal'
import { UserForm, type UserFormData } from './UserForm'
import type { UserWithPermissions } from '../types'

interface UserFormDialogProps {
  open: boolean
  /** The user to edit; none to add one. */
  user?: UserWithPermissions
  onSubmit: (data: UserFormData) => void
  onClose: () => void
  isLoading?: boolean
}

/**
 * The user form in a dialog: a fixed header (title, close), the form body
 * scrolling, and the form's own footer. The flex layout lives on an inner
 * wrapper, never on the <dialog>: a `display:flex` there would override
 * the closed dialog's `display:none` and leave it showing.
 *
 * Saving someone as an administrator (every permission: they control
 * everything) asks first, unless they already were one.
 */
export function UserFormDialog({
  open,
  user,
  onSubmit,
  onClose,
  isLoading,
}: UserFormDialogProps) {
  const { t } = useTranslation('settings')
  const dialogRef = useRef<HTMLDialogElement>(null)
  const [newAdministrator, setNewAdministrator] = useState<UserFormData>()
  const submit = (data: UserFormData) => {
    const wasAdministrator = !!user && isAdministrator(user.permissions)
    if (isAdministrator(data.permissions) && !wasAdministrator) {
      setNewAdministrator(data)
    } else {
      onSubmit(data)
    }
  }

  useEffect(() => {
    if (open) dialogRef.current?.showModal()
  }, [open])

  // Only an open one is on the page: there are several (the account menu's,
  // a page's), and a closed one would only be in the way.
  if (!open) return null

  return (
    <>
      <dialog
        ref={dialogRef}
        data-testid="user-form-dialog"
        className="fixed inset-0 m-auto p-0 rounded-xl border border-line shadow-popover backdrop:bg-black/50 bg-panel max-w-2xl w-[calc(100%-2rem)] max-h-[90vh] overflow-hidden"
        // React passes a dialog's close on to the dialogs around it: only
        // this one's own close counts.
        onClose={(event) => event.target === event.currentTarget && onClose()}
        onClick={(event) => event.target === dialogRef.current && onClose()}
      >
        <div className="flex max-h-[90vh] flex-col overflow-hidden">
          <div className="flex shrink-0 items-center justify-between gap-4 border-b border-line px-6 py-4">
            <h2 className="text-base font-semibold text-fg">
              {user
                ? t('sections.users.modals.edit.title')
                : t('sections.users.modals.create.title')}
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label={t('sections.users.modals.cancel')}
              className="-mr-1.5 shrink-0 rounded-lg p-1.5 text-fg-hint transition-colors hover:bg-hover hover:text-fg-body"
            >
              <X strokeWidth={1.5} size={16} />
            </button>
          </div>
          <UserForm
            user={user}
            onSubmit={submit}
            onCancel={onClose}
            isLoading={isLoading}
          />
        </div>
      </dialog>
      {newAdministrator && (
        <ConfirmModal
          isOpen
          variant="danger"
          title={t('sections.users.modals.administrator.title', {
            name: newAdministrator.name,
          })}
          message={t('sections.users.modals.administrator.message', {
            name: newAdministrator.name,
          })}
          confirmLabel={t('sections.users.modals.administrator.confirm')}
          cancelLabel={t('sections.users.modals.cancel')}
          onConfirm={() => {
            onSubmit(newAdministrator)
            setNewAdministrator(undefined)
          }}
          onCancel={() => setNewAdministrator(undefined)}
          testId="user-administrator-confirm"
        />
      )}
    </>
  )
}
