import type { MixLayerScope } from './types'
import { getRawDatabase } from '../../../db'

/** Removes an override (or clears the default mix); false when there was none. */
export function deleteMixLayer(scope: MixLayerScope, key: string): boolean {
  return (
    getRawDatabase()
      .query('DELETE FROM mix_layers WHERE scope = ? AND key = ?')
      .run(scope, key).changes > 0
  )
}
