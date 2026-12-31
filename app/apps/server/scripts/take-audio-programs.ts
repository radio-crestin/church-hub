import { chmodSync, copyFileSync, mkdirSync, readdirSync } from 'node:fs'
import path from 'node:path'

import { hostTargetTriple } from '../src/service/livestream/stream-engine/ffmpeg/hostTargetTriple'
import { audioProcessFile } from '../src/service/mixing/audio/audioProcessFile'
import { pluginHostFile } from '../src/service/mixing/audio/pluginHostFile'

/**
 * Takes this machine's two audio programs, built by another job on GitHub
 * (.github/actions/audio-programs), from the folder they were unpacked in to
 * app/tauri/bin. Anything else in that folder, or either program missing or not
 * a plain file, fails it before a single file is copied: what another job hands
 * over can never put a file of its choosing in the checkout.
 *
 *   bun app/apps/server/scripts/take-audio-programs.ts <from> <to>
 */
const [from, to] = process.argv.slice(2)
if (!from || !to) throw new Error('usage: take-audio-programs.ts <from> <to>')

const programs = [audioProcessFile, pluginHostFile].map((file) =>
  file(hostTargetTriple()),
)
const found = readdirSync(from, { withFileTypes: true })
const wrong = [
  ...found
    .filter((entry) => !entry.isFile() || !programs.includes(entry.name))
    .map((entry) => `not expected: ${entry.name}`),
  ...programs
    .filter((program) => !found.some((entry) => entry.name === program))
    .map((program) => `missing: ${program}`),
]
if (wrong.length > 0) {
  throw new Error(`These are not the audio programs (${wrong.join(', ')})`)
}

mkdirSync(to, { recursive: true })
for (const program of programs) {
  copyFileSync(path.join(from, program), path.join(to, program))
  chmodSync(path.join(to, program), 0o755)
}
