import { existsSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

/** A folder files are looked for in, by a short key a caller names it by (`downloads`). */
export interface UserFolder {
  key: string
  path: string
}

/**
 * A file found in one of the person's folders, as a caller sees it: its id
 * (`downloads/Sunday.scn`) and its folder's key, never its absolute path.
 */
export interface UserFile {
  id: string
  /** The file name. */
  name: string
  /** The key of the folder it is in. */
  folder: string
  size: number
  /** Unix ms. */
  modifiedAt: number
}

/** A found file with its path, for the service that reads it. */
export interface FoundUserFile extends UserFile {
  path: string
}

/**
 * The files `matches` accepts directly in `folders` (not their subfolders),
 * newest first. A folder that is missing is skipped; a file seen in two
 * folders (the home folder and Documents are not the same) is listed in each.
 */
export function findUserFiles(
  folders: UserFolder[],
  matches: (name: string) => boolean,
): FoundUserFile[] {
  const files: FoundUserFile[] = []
  for (const folder of folders) {
    if (!existsSync(folder.path)) continue
    for (const entry of readdirSync(folder.path, { withFileTypes: true })) {
      if (!entry.isFile() || !matches(entry.name)) continue
      const path = join(folder.path, entry.name)
      const stat = statSync(path)
      files.push({
        id: `${folder.key}/${entry.name}`,
        name: entry.name,
        folder: folder.key,
        size: stat.size,
        modifiedAt: stat.mtimeMs,
        path,
      })
    }
  }
  return files.sort((a, b) => b.modifiedAt - a.modifiedAt)
}

/** A found file without its path: what a caller is given. */
export function withoutPath({ path: _path, ...file }: FoundUserFile): UserFile {
  return file
}
