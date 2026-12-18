import type { MixScene, MixSceneWithLines, SceneFamily } from './types'
import type { mixingScenes } from '../../../db/schema'

export type SceneRow = typeof mixingScenes.$inferSelect

export function toMixScene(row: SceneRow): MixScene {
  return {
    id: row.id,
    kind: row.kind as MixScene['kind'],
    origin: row.origin as MixScene['origin'],
    consoleId: row.consoleId,
    family: row.family as SceneFamily,
    name: row.name,
    nodeCount: row.nodeCount,
    missing: row.missing ? (JSON.parse(row.missing) as string[]).length : 0,
    createdAt: row.createdAt.getTime(),
    updatedAt: row.updatedAt.getTime(),
  }
}

export function toMixSceneWithLines(row: SceneRow): MixSceneWithLines {
  return { ...toMixScene(row), lines: row.scn.split('\n') }
}
