/** The parts of app/tauri/tauri.conf.json a signed macOS release reads. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { TAURI_DIR } from '../mobile/run'

type TauriConfig = {
  productName: string
  version: string
  bundle: { resources: Record<string, string> }
  plugins: { updater: { pubkey: string } }
}

export function readTauriConfig(): TauriConfig {
  return JSON.parse(
    readFileSync(join(TAURI_DIR, 'tauri.conf.json'), 'utf8'),
  ) as TauriConfig
}
