import { join } from 'node:path'

import { guessManifest } from './guessManifest'
import { type AiMixingManifest, manifestSchema } from './manifestSchema'
import { readJsonFile } from './readJsonFile'

/** A recording's details as AI Mixing saved them; `guessed` when that file is lost and only the folder tells. */
export function readManifest(dir: string): {
  manifest: AiMixingManifest
  guessed: boolean
} {
  const read = manifestSchema.safeParse(
    readJsonFile(join(dir, 'recording.json')),
  )
  const tracks = (read.data?.tracks ?? []).filter((track) => track !== null)
  if (!read.success || tracks.length === 0) {
    return { manifest: guessManifest(dir), guessed: true }
  }
  return { manifest: { ...read.data, tracks }, guessed: false }
}
