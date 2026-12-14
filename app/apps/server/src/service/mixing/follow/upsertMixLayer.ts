import { readMixLayer } from './readMixLayers'
import type { MixLayer, MixLayerScope } from './types'
import { getRawDatabase } from '../../../db'
import type { MixValue } from '../types'

/** Saves the default mix or an override with exactly these values. */
export function upsertMixLayer(
  scope: MixLayerScope,
  key: string,
  values: MixValue[],
): MixLayer {
  getRawDatabase()
    .query(
      `INSERT INTO mix_layers (scope, key, mix_values, updated_at) VALUES (?, ?, ?, ?)
        ON CONFLICT (scope, key) DO UPDATE SET
          mix_values = excluded.mix_values, updated_at = excluded.updated_at`,
    )
    .run(scope, key, JSON.stringify(values), Date.now())
  const saved = readMixLayer(scope, key)
  if (!saved) throw new Error(`Saving the ${scope} mix ${key} failed`)
  return saved
}
