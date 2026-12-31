import { execFileSync, spawn } from 'node:child_process'
import { copyFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test } from '@playwright/test'

/**
 * The part of web pages on the screens that no browser shows: this system's
 * own web view (WebView2, WKWebView, WebKitGTK) under the app's page, pictured,
 * clicked and typed in by the desktop app's own code
 * (app/tauri/crates/web-page-check). It stays off the screens, silent, and
 * takes neither the pointer nor the keyboard.
 */

const TAURI_DIR = fileURLToPath(new URL('../../../tauri', import.meta.url))
const CHECK_DIR = join(TAURI_DIR, 'crates', 'web-page-check')
/** The first build compiles Tauri itself: a few minutes. */
const BUILD_MS = 25 * 60_000

function has(command: string, ...args: string[]) {
  try {
    execFileSync(command, args, { stdio: 'pipe', timeout: 30_000 })
    return true
  } catch {
    return false
  }
}

test('the desktop app works a page in this system’s own web view', async () => {
  test.setTimeout(BUILD_MS + 5 * 60_000)
  const isLinux = process.platform === 'linux'
  test.skip(!has('cargo', '--version'), 'no Rust on this machine')
  test.skip(
    isLinux &&
      !(
        has('pkg-config', '--exists', 'webkit2gtk-4.1') &&
        has('xvfb-run', '--help')
      ),
    'no WebKitGTK, or no pretend screen, on this machine',
  )

  // The versions the app ships, whatever is newer.
  copyFileSync(join(TAURI_DIR, 'Cargo.lock'), join(CHECK_DIR, 'Cargo.lock'))
  const run = ['cargo', 'run', '--quiet']
  const [command, ...args] = isLinux
    ? ['xvfb-run', '--auto-servernum', ...run]
    : run
  const check = spawn(command as string, args, {
    cwd: CHECK_DIR,
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  let said = ''
  for (const stream of [check.stdout, check.stderr]) {
    stream.on('data', (chunk: Buffer) => {
      said += chunk
    })
  }
  const code = await new Promise((resolve, reject) => {
    check.on('error', reject)
    check.on('exit', resolve)
  })
  expect(code, said).toBe(0)
  // In the run's log too: which steps this system's web view really went through.
  process.stdout.write(`${said.match(/^(ok: |a picture ).*$/gm)?.join('\n')}\n`)
  await test.info().attach('what worked', { body: said })
})
