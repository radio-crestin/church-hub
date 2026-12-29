import { createFileRoute } from '@tanstack/react-router'

import { NewCodeNote } from '~/features/direct-link'
import { SettingsLeafGuard, SettingsSection } from '~/features/settings'
import { UserList } from '~/features/users'
import { usePermissions } from '~/provider/permissions-provider'

export const Route = createFileRoute('/settings/users')({
  component: UsersSettings,
})

function UsersSettings() {
  const { needsNewCode } = usePermissions()
  return (
    <SettingsLeafGuard itemId="users">
      <SettingsSection>
        {needsNewCode ? <NewCodeNote /> : <UserList />}
      </SettingsSection>
    </SettingsLeafGuard>
  )
}
