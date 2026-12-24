import { findAiMixingSetup } from './files/findAiMixingSetup'
import { readAiMixingFiles } from './files/readAiMixingFiles'
import type { AiMixingFile, AiMixingSetup } from './types'

/** AI Mixing's setup: from the files given, else from this computer; null: it isn't here. */
export function aiMixingSetup(files?: AiMixingFile[]): AiMixingSetup | null {
  if (!files) return findAiMixingSetup()
  return {
    folder: null,
    files: files.map((f) => f.name),
    modifiedAt: null,
    ...readAiMixingFiles(files),
  }
}
