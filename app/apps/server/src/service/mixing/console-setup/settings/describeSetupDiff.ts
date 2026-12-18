import {
  describeSceneDiff,
  getSceneSchema,
  mergeScene,
} from '@church-hub/mixer-osc'

import type { ConsoleKind } from '../../types'
import type { DiffGroup } from '../types'

/** What the overlay changes on the scene, grouped by strip and section with labels and units (the review's diff). */
export function describeSetupDiff(
  lines: string[],
  overlay: string[],
  kind: ConsoleKind,
): { groups: DiffGroup[]; count: number } {
  const schema = getSceneSchema(kind === 'xair' ? 'xair' : 'x32')
  const groups = describeSceneDiff(lines, mergeScene(lines, overlay), schema)
  return { groups, count: groups.reduce((n, g) => n + g.count, 0) }
}
