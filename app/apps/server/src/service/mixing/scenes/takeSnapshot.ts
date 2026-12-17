import { readConsoleScene } from './readConsoleScene'
import type { MixScene, SceneKind, SceneOrigin } from './types'
import { insertScene } from './upsertScene'
import { MixingIncompleteError } from '../console/mixingErrors'

export interface TakeSceneInput {
  kind: SceneKind
  /** Empty: the app names it by when and how it was taken. */
  name?: string
  origin?: Extract<SceneOrigin, 'manual' | 'capture'>
}

/**
 * Reads what the console holds now and keeps it as a snapshot or a backup.
 * Throws MixingNotConnectedError when no console answers, and
 * MixingIncompleteError when it answers for only part of its scene: a
 * snapshot or backup is always whole.
 */
export async function takeScene(input: TakeSceneInput): Promise<MixScene> {
  const scene = await readConsoleScene()
  if (scene.missing > 0) throw new MixingIncompleteError(scene.missing)
  return insertScene({
    kind: input.kind,
    origin: input.origin ?? 'manual',
    consoleId: scene.consoleId,
    family: scene.family,
    name: input.name ?? '',
    lines: scene.lines,
  })
}
