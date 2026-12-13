/** Runs a release step in app/, showing its output, and stops on failure. */
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'

export const APP_DIR = join(import.meta.dir, '..', '..')
export const TAURI_DIR = join(APP_DIR, 'tauri')

export function run(
  command: string,
  args: string[],
  env: NodeJS.ProcessEnv = process.env,
): void {
  console.log(`\n$ ${command} ${args.join(' ')}`)
  execFileSync(command, args, {
    cwd: APP_DIR,
    env,
    stdio: 'inherit',
    timeout: 60 * 60_000,
  })
}
