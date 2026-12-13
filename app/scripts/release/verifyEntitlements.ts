/** biome-ignore-all lint/suspicious/noConsole: release script output */
/**
 * Each of the app's own executables in a signed bundle must carry exactly
 * its own entitlements (app/tauri/entitlements/<name>.plist for
 * Contents/MacOS/church-hub-<name>, app.plist for the app's church-hub), as
 * the codesign shim gives them while Tauri signs. A Tauri that stopped going
 * through the shim would ship the sidecar without its JIT and the app without
 * the camera: this stops the build first.
 */
import { execFileSync } from 'node:child_process'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { TAURI_DIR } from '../mobile/run'

const ENTITLEMENTS_DIR = join(TAURI_DIR, 'entitlements')

function plistAsJson(xml: string | Buffer): string {
  const json = execFileSync('plutil', ['-convert', 'json', '-o', '-', '-'], {
    input: xml,
    stdio: ['pipe', 'pipe', 'pipe'],
    timeout: 10_000,
  }).toString()
  const value = JSON.parse(json) as Record<string, unknown>
  return JSON.stringify(Object.fromEntries(Object.entries(value).sort()))
}

function signedEntitlements(executable: string): string {
  const xml = execFileSync(
    'codesign',
    ['-d', '--entitlements', '-', '--xml', executable],
    { stdio: ['ignore', 'pipe', 'pipe'], timeout: 30_000 },
  )
  return xml.length > 0 ? plistAsJson(xml) : '{}'
}

/** app.plist is the app's own; <name>.plist belongs to church-hub-<name>. */
function executableName(name: string): string {
  return name === 'app' ? 'church-hub' : `church-hub-${name}`
}

export function verifyEntitlements(app: string): void {
  for (const file of readdirSync(ENTITLEMENTS_DIR)) {
    const name = file.replace(/\.plist$/, '')
    const executable = join(app, 'Contents', 'MacOS', executableName(name))
    const expected = plistAsJson(readFileSync(join(ENTITLEMENTS_DIR, file)))
    const actual = signedEntitlements(executable)
    if (actual !== expected) {
      throw new Error(
        `${executable} is signed with ${actual}, its entitlements are ${expected}`,
      )
    }
    console.log(`${name}: signed with its own entitlements ${actual}`)
  }
}
