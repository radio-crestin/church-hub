import { affectsRoom } from './affectsRoom'
import type { MixLayer, MixLayerScope } from './types'
import { getRawDatabase } from '../../../db'
import type { MixValue } from '../types'

interface MixLayerRow {
  scope: MixLayerScope
  key: string
  mix_values: string
  updated_at: number
}

function toMixLayer(row: MixLayerRow): MixLayer {
  const values = JSON.parse(row.mix_values) as MixValue[]
  return {
    scope: row.scope,
    key: row.key,
    values,
    affectsRoom: affectsRoom(values),
    updatedAt: row.updated_at,
  }
}

/** The default mix and every override. */
export function readMixLayers(): MixLayer[] {
  return getRawDatabase()
    .query<MixLayerRow, []>(
      'SELECT scope, key, mix_values, updated_at FROM mix_layers ORDER BY scope, key',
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
      'SELECT scope, key, mix_values, updated_at FROM mix_layers WHERE scope = ? AND key = ?',
    )
    .get(scope, key)
  return row ? toMixLayer(row) : null
}
