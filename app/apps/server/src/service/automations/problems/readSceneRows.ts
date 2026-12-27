import { getRawDatabase } from '../../../db'

export interface SceneRow {
  /** Its name in OBS. */
  name: string
  /** The kinds of content that switch to it. */
  contentTypes: string[]
}

/** The OBS scenes Church Hub knows, in the order Settings lists them. */
export const readSceneRows = (): SceneRow[] =>
  getRawDatabase()
    .query<{ name: string; content_types: string }, []>(
      'SELECT obs_scene_name AS name, content_types FROM obs_scenes ORDER BY sort_order',
    )
    .all()
    .map((row) => ({
      name: row.name,
      contentTypes: JSON.parse(row.content_types) as string[],
    }))
