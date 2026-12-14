import { affectsRoom } from './affectsRoom'
import type { MixLayer, MixLayerScope } from './types'
import { getRawDatabase } from '../../../db'
import type { MixValue } from '../types'

interface MixLayerRow {
  scope: MixLayerScope
  key: string
  mix_values: string
  updated_at: number
  orphaned: number
}

/** A layer's columns, and whether its scene or song is gone. */
const COLUMNS = `scope, key, mix_values, updated_at,
  CASE scope
    WHEN 'scene' THEN NOT EXISTS (SELECT 1 FROM obs_scenes WHERE obs_scene_name = key)
    WHEN 'song' THEN NOT EXISTS (SELECT 1 FROM songs WHERE id = CAST(key AS INTEGER))
    ELSE 0
  END AS orphaned`

function toMixLayer(row: MixLayerRow): MixLayer {
  const values = JSON.parse(row.mix_values) as MixValue[]
  return {
    scope: row.scope,
    key: row.key,
    values,
    affectsRoom: affectsRoom(values),
    orphaned: row.orphaned === 1,
    updatedAt: row.updated_at,
  }
}

/** The default mix and every override. */
export function readMixLayers(): MixLayer[] {
  return getRawDatabase()
    .query<MixLayerRow, []>(
      `SELECT ${COLUMNS} FROM mix_layers ORDER BY scope, key`,
    )
    .all()
    .map(toMixLayer)
}

export function readMixLayer(
  scope: MixLayerScope,
  key: string,
): MixLayer | null {
  const row = getRawDatabase()
    .query<MixLayerRow, [string, string]>(
      `SELECT ${COLUMNS} FROM mix_layers WHERE scope = ? AND key = ?`,
    )
    .get(scope, key)
  return row ? toMixLayer(row) : null
}
