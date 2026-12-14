// Church Hub's own: the demo mixer's scenes as files, kept across restarts.
import fs from 'node:fs'
import path from 'node:path'

import { writeAtomic } from '../../playbooks/files.js'
import type { SceneStores } from './scene-store.js'

/** Each scene in `<dir>/<name>.scn`, so every process opening it sees the same mixer. */
export function fileSceneStores(dir: string): SceneStores {
  return (name) => {
    const file = path.join(dir, `${name}.scn`)
    return {
      read: () =>
        fs.existsSync(file) ? fs.readFileSync(file, 'utf-8').split('\n') : null,
      write: (lines) => {
        fs.mkdirSync(dir, { recursive: true })
        writeAtomic(file, `${lines.join('\n')}\n`)
      },
    }
  }
}
