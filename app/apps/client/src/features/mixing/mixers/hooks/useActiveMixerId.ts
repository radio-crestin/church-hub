import { useMixers } from './useMixers'
import { usePermissions } from '~/provider/permissions-provider'

/** The chosen console's id: where changes go, and the only mixer whose changes can be undone now; null with none. */
export function useActiveMixerId(): string | null {
  const { hasPermission } = usePermissions()
  const { data } = useMixers(hasPermission('mixing.view'))
  return data?.find((mixer) => mixer.active)?.id ?? null
}
