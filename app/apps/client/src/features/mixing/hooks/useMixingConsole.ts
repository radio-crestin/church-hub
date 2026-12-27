import { usePermissions } from '~/provider/permissions-provider'
import { useMixingStatus } from './useMixingStatus'
import { useMixState } from './useMixState'

/** The console's status and strips, and what this user may do with them. */
export function useMixingConsole() {
  const { hasPermission } = usePermissions()
  // Automations shows sentences about the mixer to people who may not see it.
  const status = useMixingStatus(hasPermission('mixing.view'))
  const isConnected = status.data?.state === 'connected'
  const mix = useMixState(isConnected)
  return {
    status: status.data,
    isLoading: status.isLoading,
    isConnected,
    mix: mix.data,
    canControl: hasPermission('mixing.control'),
    canSetup: hasPermission('mixing.setup'),
  }
}
