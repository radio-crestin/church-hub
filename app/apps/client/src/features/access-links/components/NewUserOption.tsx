import { Plus } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { NewUserDialog, type UserWithPermissions } from '~/features/users'

/**
 * "Add user", under the users to pick from: the same form as in
 * Settings › Users, and the user it makes is the one picked.
 */
export function NewUserOption({
  onCreated,
}: {
  onCreated: (user: UserWithPermissions) => void
}) {
  const { t } = useTranslation('settings')
  const [open, setOpen] = useState(false)

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        data-testid="access-new-user"
        className="flex min-h-11 w-full items-center gap-3 rounded-lg px-2 text-left text-sm text-fg-label transition-colors hover:bg-hover hover:text-fg focus:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-focus"
      >
        <span
          aria-hidden
          className="flex size-8 shrink-0 items-center justify-center rounded-full bg-field"
        >
          <Plus size={16} strokeWidth={1.5} />
        </span>
        {t('sections.users.addUser')}
      </button>
      <NewUserDialog
        open={open}
        onClose={() => setOpen(false)}
        onCreated={(user) => {
          setOpen(false)
          onCreated(user)
        }}
      />
    </>
  )
}
