import { hasChurchPc } from '~/features/app-runtime'
import { usePermissions } from '~/provider/permissions-provider'

/**
 * Who this user is to the proposals: one who proposes (may not present),
 * one who answers (may present), or neither. Proposals are kept on the
 * church computer: the desktop app, its LAN page and the web app connected
 * to it over WebRTC reach them; a browser's own server doesn't.
 */
export function useProposalRole() {
  const { hasPermission, isLoading } = usePermissions()
  const reachesPc = hasChurchPc() && !isLoading
  const canAnswer = reachesPc && hasPermission('control_room.control')
  const canPropose =
    reachesPc && !canAnswer && hasPermission('control_room.propose')
  return { canPropose, canAnswer }
}
