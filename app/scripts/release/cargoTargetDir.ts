/**
 * Cargo's target folder for the shell, where `tauri build` leaves its
 * bundles: a worktree's .cargo/config.toml may point it at the main
 * checkout's, so it is asked for, never assumed.
 */
import { execFileSync } from 'node:child_process'

import { TAURI_DIR } from '../mobile/run'

export function cargoTargetDir(): string {
  const metadata = execFileSync(
    'cargo',
    ['metadata', '--format-version', '1', '--no-deps'],
    { cwd: TAURI_DIR, stdio: ['ignore', 'pipe', 'pipe'], timeout: 120_000 },
  ).toString()
  return (JSON.parse(metadata) as { target_directory: string }).target_directory
}
