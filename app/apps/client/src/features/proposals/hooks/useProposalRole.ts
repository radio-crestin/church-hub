import { isPhoneDemo, isWebApp } from '~/config'
import { usePermissions } from '~/provider/permissions-provider'

/**
 * Who this user is to the proposals: one who proposes (may not present),
 * one who answers (may present), or neither. Proposals reach the church PC
 * only from its own server: never from the web app's in-page one.
 */
export function useProposalRole() {
  const { hasPermission, isLoading } = usePermissions()
  const reachesPc = !isWebApp && !isPhoneDemo()
  const canAnswer =
    reachesPc && !isLoading && hasPermission('control_room.control')
  const canPropose =
    reachesPc &&
    !isLoading &&
    !canAnswer &&
    hasPermission('control_room.propose')
  return { canPropose, canAnswer }
}
