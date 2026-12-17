import { usePermissions } from '~/provider/permissions-provider'

/**
 * Who proposes changes to a program (`programs.propose`, and no right to
 * edit it) and who approves them (`programs.approve`).
 */
export function useProgramProposalRole() {
  const { hasPermission } = usePermissions()
  const canView = hasPermission('programs.view')
  return {
    canPropose:
      canView &&
      hasPermission('programs.propose') &&
      !hasPermission('programs.edit'),
    canApprove: canView && hasPermission('programs.approve'),
  }
}
