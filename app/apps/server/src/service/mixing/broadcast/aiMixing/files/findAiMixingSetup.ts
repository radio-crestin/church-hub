import { existsSync, statSync } from 'node:fs'
import { join } from 'node:path'

import { aiMixingFolders } from './aiMixingFolders'
import { aiMixingBroadcastSchema, aiMixingEngineSchema } from './aiMixingSchema'
import { readAiMixingFile } from './readAiMixingFile'
import type { AiMixingCard, AiMixingSetup } from '../types'

/** The mix's file and its engine's: the app's, and those of AI Mixing run from its source (its dev host). */
const PAIRS = [
  ['broadcast.json', 'audio-engine.json'],
  ['broadcast-dev-host.json', 'audio-engine-dev-host.json'],
] as const

function readCard(path: string): AiMixingCard | null {
  if (!existsSync(path)) return null
  const engine = readAiMixingFile(path, aiMixingEngineSchema)
  return {
    deviceId: engine.deviceId,
    deviceName: engine.deviceName,
    sampleRate: engine.sampleRate,
    bufferFrames: engine.bufferSize,
    hostFxSlots: engine.slots.length,
  }
}

/** AI Mixing's setup on this computer, the one saved last when there are more; null: none. Only read. */
export function findAiMixingSetup(): AiMixingSetup | null {
  const [newest] = aiMixingFolders()
    .flatMap((folder) =>
      PAIRS.map(([mix, engine]) => ({
        folder,
        mix: join(folder, mix),
        engine: join(folder, engine),
      })),
    )
    .filter(({ mix }) => existsSync(mix))
    .map((found) => ({ ...found, modifiedAt: statSync(found.mix).mtimeMs }))
    .sort((a, b) => b.modifiedAt - a.modifiedAt)
  if (!newest) return null
  return {
    folder: newest.folder,
    mix: readAiMixingFile(newest.mix, aiMixingBroadcastSchema).config,
    card: readCard(newest.engine),
  }
}
