import { existsSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

import { aiMixingFolders } from './aiMixingFolders'
import { readAiMixingFiles } from './readAiMixingFiles'
import type { AiMixingSetup } from '../types'

/** The mix's file and its engine's: the app's, and those of AI Mixing run from its source (its dev host). */
const PAIRS = [
  ['broadcast.json', 'audio-engine.json'],
  ['broadcast-dev-host.json', 'audio-engine-dev-host.json'],
] as const

/** AI Mixing's setup on this computer, the one saved last when there are more; null: none. Only read. */
export function findAiMixingSetup(): AiMixingSetup | null {
  const [newest] = aiMixingFolders()
    .flatMap((folder) =>
      PAIRS.map((names) => ({ folder, names, mix: join(folder, names[0]) })),
    )
    .filter(({ mix }) => existsSync(mix))
    .map((found) => ({ ...found, modifiedAt: statSync(found.mix).mtimeMs }))
    .sort((a, b) => b.modifiedAt - a.modifiedAt)
  if (!newest) return null
  const { folder, modifiedAt } = newest
  const names = newest.names.filter((name) => existsSync(join(folder, name)))
  const files = names.map((name) => ({
    name,
    text: readFileSync(join(folder, name), 'utf8'),
  }))
  return {
    folder,
    files: names,
    modifiedAt: Math.round(modifiedAt),
    ...readAiMixingFiles(files),
  }
}
