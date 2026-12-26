import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { runTool } from './runTool'
import type { Language } from './types'

export interface SpokenLine {
  language: Language
  text: string
  /** The .wav to write. */
  file: string
}

/**
 * Says each line with a voice that runs on this computer (speak.py), free:
 * Kokoro in English, Piper's "mihai" in Romanian. The voices are downloaded
 * once, into `voicesDir`.
 */
export async function speak(
  lines: SpokenLine[],
  { workDir, voicesDir }: { workDir: string; voicesDir: string },
) {
  const list = join(workDir, 'lines.json')
  writeFileSync(list, JSON.stringify(lines))
  const script = join(import.meta.dirname, 'speak.py')
  await runTool('uv', ['run', '--quiet', script, list, voicesDir], 600_000)
}
