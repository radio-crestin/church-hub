import type { DeviceAccount } from './protocol'
import { upsertRole } from '../../../../../server/src/service/sync/records/roles'
import { upsertUser } from '../../../../../server/src/service/sync/records/users'
import { withTriggersSuppressed } from '../../../../../server/src/service/sync/syncStateStore'

/**
 * The device's user and role, as the sync service named them, put in a new
 * database before its first sync: the page signs in as that user at once,
 * with the permissions the service checks its writes against. They are the
 * church's rows (same uuids), never sent up: the first sync writes them
 * over as the church's snapshot has them (dated 0, any version is newer).
 */
export function addDeviceAccount({ user, role }: DeviceAccount): void {
  withTriggersSuppressed(() => {
    if (role) {
      upsertRole({
        uuid: role.id,
        name: role.name,
        isSystem: 0,
        permissions: role.permissions,
        createdAt: 0,
        updatedAt: 0,
      })
    }
    upsertUser({
      uuid: user.id,
      name: user.name,
      isActive: user.isActive ? 1 : 0,
      isSuperAdmin: user.isSuperAdmin ? 1 : 0,
      roleUuid: user.roleId,
      permissions: user.permissions,
      email: user.email ?? null,
      createdAt: 0,
      updatedAt: 0,
    })
  })
}
