import {
  copyFileSync,
  existsSync,
  mkdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { join } from 'node:path'

import { killAndWait } from './kill-and-wait'
import { spawnTracked } from './spawn-tracked'
import { makeTempDir, removeTempDir } from './temp-dir'
import { TEST_OBS_PROCESS, TEST_USER_HOME } from '../../playwright.config'

const APP_FOLDERS: Partial<Record<NodeJS.Platform, string>> = {
  win32: 'AppData/Roaming',
  darwin: 'Library/Application Support',
}

/** Where an OBS of the test server's person keeps its settings. */
export const OBS_FOLDER = join(
  TEST_USER_HOME,
  APP_FOLDERS[process.platform] ?? '.config',
  'obs-studio',
)

/** OBS as opened once on this computer: these files among its settings; none for no OBS at all. */
export function writeObsSettings(files: Record<string, string>): void {
  rmSync(OBS_FOLDER, { recursive: true, force: true })
  for (const [path, text] of Object.entries(files)) {
    const file = join(OBS_FOLDER, path)
    mkdirSync(join(file, '..'), { recursive: true })
    writeFileSync(file, text)
  }
}

/** A program that only waits, under OBS's name in the list of running programs. */
function idleProgram(path: string): string[] {
  if (process.platform === 'win32') {
    copyFileSync('C:\\Windows\\System32\\ping.exe', path)
    return ['-n', '600', '127.0.0.1']
  }
  if (process.platform === 'darwin') {
    copyFileSync('/bin/sleep', path)
    return ['600']
  }
  // Linux names a script by its own file, not by the shell that runs it.
  writeFileSync(path, '#!/bin/sh\nread -r _\n', { mode: 0o755 })
  return []
}

/** Opens OBS as this computer's list of programs shows it; the answer closes it. */
export async function openObs(): Promise<() => Promise<void>> {
  const folder = makeTempDir('church-hub-e2e-obs-')
  const path = join(folder, TEST_OBS_PROCESS)
  const child = spawnTracked(path, idleProgram(path), {
    stdio: ['pipe', 'ignore', 'ignore'],
  })
  await new Promise((resolve, reject) => {
    child.once('spawn', resolve)
    child.once('error', reject)
  })
  return async () => {
    await killAndWait([child])
    if (existsSync(folder)) removeTempDir(folder)
  }
}
