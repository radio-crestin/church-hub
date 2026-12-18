import { readFileSync } from 'node:fs'
import { dirname } from 'node:path'

import { mixingLogger } from '../../logger'

export interface TracktionProject {
  id: number
  dir: string
  /** Item id → its name and file (relative to the project folder). */
  items: Map<number, { name: string; file: string }>
}

/** A .tracktion project file: "TP01", its id, then an index of items (name, type, description, file); null when not one. */
export function readTracktionProject(file: string): TracktionProject | null {
  let buf: Buffer
  try {
    buf = readFileSync(file)
  } catch (error) {
    mixingLogger.debug('Import: a Tracktion project file not read', {
      file,
      error: String(error),
    })
    return null
  }
  if (buf.length < 20 || buf.toString('ascii', 0, 4) !== 'TP01') return null
  const id = buf.readInt32LE(4) >>> 0
  const objectOffset = buf.readInt32LE(8)
  const items: TracktionProject['items'] = new Map()
  const dir = dirname(file)
  if (objectOffset <= 0 || objectOffset + 4 > buf.length) {
    return { id, dir, items }
  }
  const count = buf.readInt32LE(objectOffset)
  /** A zero-ended string at `from`, and where the next starts; null when it runs off the end. */
  const cstring = (from: number): [string, number] | null => {
    const end = buf.indexOf(0, from)
    return end < 0 ? null : [buf.toString('utf8', from, end), end + 1]
  }
  for (let i = 0; i < Math.min(count, 20_000); i++) {
    const entry = objectOffset + 4 + i * 8
    if (entry + 8 > buf.length) break
    const itemId = buf.readInt32LE(entry)
    const offset = buf.readInt32LE(entry + 4)
    if (offset <= 0 || offset >= buf.length) continue
    const name = cstring(offset)
    const type = name && cstring(name[1])
    const description = type && cstring(type[1])
    const itemFile = description && cstring(description[1])
    if (name && itemFile) {
      items.set(itemId >>> 0, { name: name[0], file: itemFile[0] })
    }
  }
  return { id, dir, items }
}
