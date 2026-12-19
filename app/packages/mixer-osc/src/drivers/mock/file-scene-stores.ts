// Church Hub's own: the practice mixer's scenes as files, kept across restarts.
import fs from 'node:fs'
import path from 'node:path'

import type { SceneStores } from './scene-store.js'
import { writeAtomic } from '../../playbooks/files.js'

/** Each scene in `<dir>/<name>.scn`, so every process opening it sees the same mixer. */
export function fileSceneStores(dir: string): SceneStores {
  return (name) => {
    const file = path.join(dir, `${name}.scn`)
    return {
      read: () =>
        fs.existsSync(file) ? fs.readFileSync(file, 'utf-8').split('\n') : null,
      // Atomic, so other processes never read a half-written scene.
      write: (lines) => {
        fs.mkdirSync(dir, { recursive: true })
        writeAtomic(file, `${lines.join('\n')}\n`)
      },
      // An atomic write is a new file (inode), an edit in place moves its size or time.
      stamp: () => {
        const stat = fs.statSync(file)
        return `${stat.ino}:${stat.size}:${stat.mtimeMs}`
      },
    }
  }
}
