import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { homedir } from 'node:os'
import { basename, extname, join } from 'node:path'

import { getScene } from './getScene'
import { importScene } from './importScene'
import { sceneFileText } from './sceneFile'
import { MAX_SCENE_FILE_BYTES, type MixScene, type SceneKind } from './types'
import {
  MixingNotFoundError,
  MixingTooLargeError,
} from '../console/mixingErrors'

/** Where Church Hub saves the scene files it exports. */
export function sceneFilesFolder(): string {
  return join(homedir(), 'Documents', 'Church Hub', 'Mixing')
}

/** The folders looked in for scene files: Church Hub's own, then the usual ones. */
function folders(): string[] {
  const home = homedir()
  return [
    sceneFilesFolder(),
    join(home, 'Downloads'),
    join(home, 'Desktop'),
    join(home, 'Documents'),
    home,
  ]
}

export interface SceneFile {
  path: string
  name: string
  size: number
  /** Unix ms. */
  modifiedAt: number
}

/**
 * The .scn files in Church Hub's own folder, Downloads, Desktop, Documents
 * and the home folder (not their subfolders), newest first.
 * AI Mixing: osc_backup_files.
 */
export function listSceneFiles(): SceneFile[] {
  const files: SceneFile[] = []
  for (const folder of folders()) {
    if (!existsSync(folder)) continue
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      if (!entry.isFile() || extname(entry.name).toLowerCase() !== '.scn') {
        continue
      }
      const path = join(folder, entry.name)
      const stat = statSync(path)
      files.push({
        path,
        name: basename(entry.name, extname(entry.name)),
        size: stat.size,
        modifiedAt: stat.mtimeMs,
      })
    }
  }
  return files.sort((a, b) => b.modifiedAt - a.modifiedAt)
}

const SAFE_NAME = /[^\p{L}\p{N} ._-]+/gu

/** A file name for the scene that isn't taken yet: an export never overwrites. */
function freePath(folder: string, name: string): string {
  const base = name.replace(SAFE_NAME, '').trim() || 'Scene'
  let path = join(folder, `${base}.scn`)
  for (let n = 2; existsSync(path); n++) path = join(folder, `${base} ${n}.scn`)
  return path
}

/**
 * Saves a snapshot or backup as a .scn file in Church Hub's folder, never
 * over another file; returns its path. AI Mixing: osc_export_snapshot,
 * osc_backup_export.
 */
export function exportSceneFile(id: number, fileName?: string): string {
  const scene = getScene(id)
  const folder = sceneFilesFolder()
  mkdirSync(folder, { recursive: true })
  const stamp = new Date(scene.createdAt).toISOString().slice(0, 16)
  const path = freePath(
    folder,
    fileName || scene.name || `${scene.kind} ${stamp.replace(':', '-')}`,
  )
  writeFileSync(path, sceneFileText(scene))
  return path
}

/**
 * Keeps one of the files listSceneFiles finds as a snapshot or backup, by
 * its path (no other path is read, and none over 1 MB). AI Mixing:
 * osc_import_snapshot, osc_backup_import.
 */
export function importSceneFile(
  path: string,
  input: { kind?: SceneKind; name?: string; consoleId?: string | null } = {},
): MixScene {
  const file = listSceneFiles().find((candidate) => candidate.path === path)
  if (!file) throw new MixingNotFoundError('No such scene file')
  if (file.size > MAX_SCENE_FILE_BYTES) {
    throw new MixingTooLargeError('A scene file is at most 1 MB')
  }
  return importScene({
    ...input,
    text: readFileSync(file.path, 'utf8'),
    fallbackName: file.name,
  })
}
