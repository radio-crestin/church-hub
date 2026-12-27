import { usePermissions } from '~/provider/permissions-provider'

/** The kinds of automations this person may make: each needs what its own settings need. */
export function useMayMake() {
  const { hasPermission } = usePermissions()
  const may = {
    mixer: hasPermission('mixing.control'),
    presentation: hasPermission('programs.edit'),
    scene: hasPermission('settings.edit'),
  }
  return { ...may, any: may.mixer || may.presentation || may.scene }
}
