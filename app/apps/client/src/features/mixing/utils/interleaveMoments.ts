import type { ChangeGroup } from './groupChanges'
import type { MixLocator, MixScene } from '../types'

export type ChangesItem =
  | { kind: 'group'; group: ChangeGroup; at: number }
  | { kind: 'snapshot'; scene: MixScene; at: number }
  | { kind: 'marker'; marker: MixLocator; at: number }

/** Change groups, snapshots and markers together by time, newest first. */
export function interleaveMoments(
  groups: ChangeGroup[],
  snapshots: MixScene[],
  markers: MixLocator[],
): ChangesItem[] {
  return [
    ...groups.map(
      (group): ChangesItem => ({
        kind: 'group',
        group,
        at: group.changes[0]?.at ?? 0,
      }),
    ),
    ...snapshots.map(
      (scene): ChangesItem => ({
        kind: 'snapshot',
        scene,
        at: scene.createdAt,
      }),
    ),
    ...markers.map(
      (marker): ChangesItem => ({ kind: 'marker', marker, at: marker.at }),
    ),
  ].sort((a, b) => b.at - a.at)
}
