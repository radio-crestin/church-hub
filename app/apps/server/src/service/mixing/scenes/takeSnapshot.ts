import { readConsoleScene } from './readConsoleScene'
import type { MixScene, SceneKind, SceneOrigin } from './types'
import { insertScene } from './upsertScene'
import { saveInBackground } from '../../../db/writeTurns'

export interface TakeSceneInput {
  kind: SceneKind
  /** Empty: the app names it by when and how it was taken. */
  name?: string
  origin?: Extract<SceneOrigin, 'manual' | 'capture'>
}

/**
 * Reads what the console holds now and keeps it as a snapshot or a backup.
 * Throws MixingNotConnectedError when no console answers. Nodes it never
 * answered for, even asked again, are kept as `missing`: unknown in its
 * diffs and left as they are by its restore.
 */
export async function takeScene(input: TakeSceneInput): Promise<MixScene> {
  const scene = await readConsoleScene()
  return saveInBackground(() =>
    insertScene({
      kind: input.kind,
      origin: input.origin ?? 'manual',
      consoleId: scene.consoleId,
      family: scene.family,
      name: input.name ?? '',
      lines: scene.lines,
      missing: scene.missing,
    }),
  )
}
