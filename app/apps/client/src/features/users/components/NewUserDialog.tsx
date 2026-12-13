import { useTranslation } from 'react-i18next'

import { useToast } from '~/ui/toast'
import { createLogger } from '~/utils/logger'
import type { UserFormData } from './UserForm'
import { UserFormDialog } from './UserFormDialog'
import { useCreateUser } from '../hooks'
import type { UserWithPermissions } from '../types'

const logger = createLogger('users')

interface NewUserDialogProps {
  open: boolean
  onClose: () => void
  onCreated: (user: UserWithPermissions) => void
}

/** "Add user": the user form in a dialog; it closes on the user made. */
export function NewUserDialog({
  open,
  onClose,
  onCreated,
}: NewUserDialogProps) {
  const { t } = useTranslation('settings')
  const { showToast } = useToast()
  const createUser = useCreateUser()

  const create = async (data: UserFormData) => {
    try {
      const result = await createUser.mutateAsync({
        name: data.name,
        email: data.email || null,
        permissions: data.permissions,
        password: data.password || undefined,
      })
      showToast(t('sections.users.toast.created'), 'success')
      onClose()
      onCreated(result.user)
    } catch (error) {
      logger.error('User not created', error)
      showToast(t('sections.users.toast.error'), 'error')
    }
  }

  return (
    <UserFormDialog
      open={open}
      onSubmit={(data) => void create(data)}
      onClose={onClose}
      isLoading={createUser.isPending}
    />
  )
}
