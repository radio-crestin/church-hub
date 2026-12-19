import { useHasPermission } from '~/ui/PermissionGate'

/**
 * Whether this user may change what the screens show: put something up,
 * move it on, hide it (`control_room.control`, as the server checks it).
 * Someone who only follows them (Worship team) sees the preview without
 * these controls.
 */
export function useCanPresent(): boolean {
  return useHasPermission('control_room.control')
}
