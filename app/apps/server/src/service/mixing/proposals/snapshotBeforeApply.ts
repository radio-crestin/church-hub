import { takeScene } from '../scenes/takeSnapshot'
import { MAX_SCENE_NAME } from '../scenes/types'

/** The console backup taken just before proposals are applied: putting it back undoes them all. */
export async function snapshotBeforeApply(what: string): Promise<number> {
  const scene = await takeScene({
    kind: 'backup',
    name: `Before ${what}`.slice(0, MAX_SCENE_NAME),
  })
  return scene.id
}
