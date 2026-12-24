import { existsSync, readFileSync } from 'node:fs'

import { mixingLogger } from '../../logger'

/** A JSON file's content: undefined when it isn't there, null when it can't be read (damaged). */
export function readJsonFile(file: string): unknown {
  if (!existsSync(file)) return undefined
  try {
    return JSON.parse(readFileSync(file, 'utf8'))
  } catch (error) {
    mixingLogger.warn("An AI Mixing file can't be read", {
      file,
      error: String(error),
    })
    return null
  }
}
