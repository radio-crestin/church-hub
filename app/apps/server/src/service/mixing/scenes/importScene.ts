import { parseSceneFile } from './sceneFile'
import {
  MAX_SCENE_FILE_BYTES,
  MAX_SCENE_NAME,
  type MixScene,
  type SceneKind,
} from './types'
import { insertScene } from './upsertScene'
import { MixingTooLargeError } from '../console/mixingErrors'

export interface ImportSceneInput {
  text: string
  /** What to keep it as; the file's own kind, else a snapshot. */
  kind?: SceneKind
  /** The file's own name (or its file name) when omitted. */
  name?: string
  /** The name when neither `name` nor the file has one: its file name. */
  fallbackName?: string
  /** The saved console it belongs to (a backup in Settings › Mixing › Devices). */
  consoleId?: string | null
}

/**
 * Keeps a scene file as a snapshot or backup, without writing it to the
 * console (restore does that, as one change you can undo). Throws
 * MixingTooLargeError past 1 MB, and MixingInputError for a file that isn't
 * a whole console scene.
 * AI Mixing: osc_import_snapshot, osc_backup_import.
 */
export function importScene(input: ImportSceneInput): MixScene {
  if (Buffer.byteLength(input.text) > MAX_SCENE_FILE_BYTES) {
    throw new MixingTooLargeError('A scene file is at most 1 MB')
  }
  const file = parseSceneFile(input.text)
  return insertScene({
    kind: input.kind ?? file.kind ?? 'snapshot',
    origin: 'import',
    consoleId: input.consoleId ?? null,
    family: file.family,
    // A file's own name (a tool's import from disk) is capped like any other.
    name: (input.name ?? (file.name || input.fallbackName || '')).slice(
      0,
      MAX_SCENE_NAME,
    ),
    lines: file.lines,
  })
}
