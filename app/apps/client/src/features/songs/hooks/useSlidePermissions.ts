import { useHasPermission } from '~/ui/PermissionGate'

/**
 * What the signed-in user may do with a slide in a list: show it on the
 * screens (running the presentation), and edit, copy or delete it (editing
 * songs) — the same permissions the server checks for each.
 */
export function useSlidePermissions() {
  return {
    canPresent: useHasPermission('control_room.control'),
    canEdit: useHasPermission('songs.edit'),
  }
}
