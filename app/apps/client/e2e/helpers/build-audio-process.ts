import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const BUILD_AUDIO = fileURLToPath(
  new URL('../../../server/scripts/build-audio.ts', import.meta.url),
)
/** Longer than build-audio.ts gives the build itself, so it is the one to say that it took too long. */
const BUILD_TIMEOUT_MS = 50 * 60_000

/**
 * Builds the audio process (app/tauri/crates/church-hub-audio) the test
 * servers spawn, so they never run a stale one; a no-op when nothing in the
 * crates changed. Bun runs the script: Playwright itself runs on Node.
 * Called once per run, from global-setup.ts.
 */
export function buildAudioProcess(): void {
  const result = spawnSync('bun', [BUILD_AUDIO, '--if-cargo'], {
    stdio: 'pipe',
    timeout: BUILD_TIMEOUT_MS,
  })
  if (result.status !== 0) {
    throw new Error(
      `build-audio.ts failed:\n${result.stdout?.toString()}\n${result.stderr?.toString()}`,
    )
  }
}
