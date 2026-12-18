import type { z } from 'zod'

import type { sceneFileInput } from './schemas'
import { MixingInputError } from '../../console/mixingErrors'
import { importScene } from '../../scenes/importScene'
import { importSceneFile } from '../../scenes/sceneFiles'
import type { MixScene, SceneKind } from '../../scenes/types'

/** Keeps a scene file as `kind`, from a found file's id or its text; writes nothing to the console. */
export function importSceneInput(
  { fileId, text, name, consoleId }: z.infer<typeof sceneFileInput>,
  kind: SceneKind,
): MixScene {
  if ((fileId === undefined) === (text === undefined)) {
    throw new MixingInputError(
      'Give a `fileId` (osc_backup_files) or the `text`',
    )
  }
  return fileId === undefined
    ? importScene({ text: text as string, kind, name, consoleId })
    : importSceneFile(fileId, { kind, name, consoleId })
}
