import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, extname, join } from 'node:path'

import { getScene } from './getScene'
import { importScene } from './importScene'
import { sceneFileText } from './sceneFile'
import { MAX_SCENE_FILE_BYTES, type MixScene, type SceneKind } from './types'
import {
  type FoundUserFile,
  findUserFiles,
  type UserFile,
  type UserFolder,
  withoutPath,
} from '../../../utils/findUserFiles'
import { userHome } from '../../../utils/userHome'
import {
  MixingNotFoundError,
  MixingTooLargeError,
} from '../console/mixingErrors'

/** The key of Church Hub's own folder for scene files (Documents/Church Hub/Mixing). */
const OWN_FOLDER = 'church-hub'

/** The folders looked in for scene files: Church Hub's own, then the usual ones. */
function sceneFolders(): UserFolder[] {
  const home = userHome()
  return [
    { key: OWN_FOLDER, path: join(home, 'Documents', 'Church Hub', 'Mixing') },
    { key: 'downloads', path: join(home, 'Downloads') },
    { key: 'desktop', path: join(home, 'Desktop') },
    { key: 'documents', path: join(home, 'Documents') },
    { key: 'home', path: home },
  ]
}

const isSceneFile = (name: string) => extname(name).toLowerCase() === '.scn'

function foundSceneFiles(): FoundUserFile[] {
  return findUserFiles(sceneFolders(), isSceneFile)
}

/**
 * The .scn files in Church Hub's own folder, Downloads, Desktop, Documents
 * and the home folder (not their subfolders), newest first, by id and
 * folder, never their paths. AI Mixing: osc_backup_files.
 */
export function listSceneFiles(): UserFile[] {
  return foundSceneFiles().map(withoutPath)
}

const SAFE_NAME = /[^\p{L}\p{N} ._-]+/gu

/** A file name for the scene that isn't taken yet: an export never overwrites. */
function freeName(folder: string, name: string): string {
  const base = name.replace(SAFE_NAME, '').trim().slice(0, 100) || 'Scene'
  let file = `${base}.scn`
  for (let n = 2; existsSync(join(folder, file)); n++) file = `${base} ${n}.scn`
  return file
}

/**
 * Saves a snapshot or backup as a .scn file (X32-Edit and another Church
 * Hub open it) in Church Hub's folder, never over another file; returns
 * the file. AI Mixing: osc_export_snapshot, osc_backup_export.
 */
export function exportSceneFile(id: number, fileName?: string): UserFile {
  const scene = getScene(id)
  const folder = sceneFolders()[0]!
  mkdirSync(folder.path, { recursive: true })
  const stamp = new Date(scene.createdAt).toISOString().slice(0, 16)
  const name = freeName(
    folder.path,
    fileName || scene.name || `${scene.kind} ${stamp.replace(':', '-')}`,
  )
  writeFileSync(join(folder.path, name), sceneFileText(scene))
  return listSceneFiles().find((file) => file.id === `${OWN_FOLDER}/${name}`)!
}

/**
 * Keeps one of the files listSceneFiles finds as a snapshot or backup, by
 * its id (no other file is read, and none over 1 MB); nothing is written to
 * the console. AI Mixing: osc_import_snapshot, osc_backup_import.
 */
export function importSceneFile(
  fileId: string,
  input: { kind?: SceneKind; name?: string; consoleId?: string | null } = {},
): MixScene {
  const file = foundSceneFiles().find((candidate) => candidate.id === fileId)
  if (!file) {
    throw new MixingNotFoundError('No such scene file: see osc_backup_files')
  }
  if (file.size > MAX_SCENE_FILE_BYTES) {
    throw new MixingTooLargeError('A scene file is at most 1 MB')
  }
  return importScene({
    ...input,
    text: readFileSync(file.path, 'utf8'),
    fallbackName: basename(file.name, extname(file.name)),
  })
}
