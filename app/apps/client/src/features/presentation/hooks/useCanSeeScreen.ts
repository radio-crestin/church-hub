import { useHasPermission } from '~/provider/permissions-provider'

/**
 * Whether this user may see what the screens show now: the live preview,
 * the slide on screen (`control_room.view`, as the server checks it on
 * /api/presentation/state and its pushes). The Public account, with songs
 * and the Bible only, reads them without it. A screen window (no
 * permissions provider) runs on the church computer, which may.
 */
export function useCanSeeScreen(): boolean {
  return useHasPermission('control_room.view')
}
