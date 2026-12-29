// TEMPORARY (T-436): GitHub's Windows runs only the web page check, with and
// without the fix, before it installs anything; every other job ends here.
import { spawnSync } from 'node:child_process'
import { copyFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

if (process.env.CI && process.platform === 'win32' && process.env.GITHUB_JOB === 'e2e') {
  const tauri = fileURLToPath(new URL('../tauri/', import.meta.url))
  const cwd = `${tauri}crates/web-page-check`
  copyFileSync(`${tauri}Cargo.lock`, `${cwd}/Cargo.lock`)
  for (const TRIAL of ['fixed', 'fixed', 'fixed', 'without']) {
    const { status } = spawnSync('cargo', ['run', '--quiet'], {
      cwd,
      env: { ...process.env, TRIAL },
      stdio: 'inherit',
      timeout: 20 * 60_000,
    })
    process.stdout.write(`trial ${TRIAL} ended with ${status}\n`)
  }
}
if (process.env.CI) process.exit(1)
