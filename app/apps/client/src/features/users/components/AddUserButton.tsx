import { Plus } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { usePermissions } from '~/provider/permissions-provider'
import { Button } from '~/ui/button/Button'
import { NewUserDialog } from './NewUserDialog'
import type { UserWithPermissions } from '../types'

/**
 * "Add user", beside a list of users to pick from: the Settings › Users
 * form, and the user it makes goes to `onCreated`. Only the super admin
 * (or the computer itself) may add users, on a device that came by a new
 * code: no one else sees it.
 */
export function AddUserButton({
  onCreated,
  testId,
}: {
  onCreated: (user: UserWithPermissions) => void
  testId: string
}) {
  const { t } = useTranslation('settings')
  const { isApp, needsNewCode } = usePermissions()
  const [open, setOpen] = useState(false)

  if (!isApp || needsNewCode) return null

  return (
    <>
      <Button
        variant="secondary"
        onClick={() => setOpen(true)}
        data-testid={testId}
        className="shrink-0"
      >
        <Plus size={16} strokeWidth={1.5} />
        {t('sections.users.addUser')}
      </Button>
      <NewUserDialog
        open={open}
        onClose={() => setOpen(false)}
        onCreated={onCreated}
      />
    </>
  )
}
