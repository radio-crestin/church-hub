import { mkdir, rename, rm } from 'node:fs/promises'
import { dirname, join } from 'node:path'

import { atMost } from './atMost'
import { drawMediaStill } from './drawMediaStill'
import { mediaStillPath } from './mediaStillPath'

/** FFmpeg at work at once: a new gallery of hundreds leaves the PC its cores. */
const oneOfTwo = atMost(2)

/** Being made now, so a file asked for twice is drawn once. */
const making = new Map<string, Promise<void>>()

/** Makes and keeps the still of gallery file `id`, read from `source`. */
export function makeMediaStill(id: string, source: string): Promise<void> {
  const running = making.get(id)
  if (running) return running
  const made = oneOfTwo(async () => {
    const path = mediaStillPath(id)
    const part = join(dirname(path), `.${id}.part`)
    await mkdir(dirname(path), { recursive: true })
    try {
      await drawMediaStill(source, part)
      await rename(part, path)
    } finally {
      await rm(part, { force: true })
    }
  }).finally(() => making.delete(id))
  making.set(id, made)
  return made
}
