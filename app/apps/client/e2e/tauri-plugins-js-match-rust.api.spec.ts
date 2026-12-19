import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test } from '@playwright/test'

/**
 * Every Tauri plugin's JavaScript half is the same version as its Rust half.
 * They talk over IPC, and a patch release may change how: tauri-plugin-http
 * 2.5.5 moved response bodies from a channel to one chunk per call. With the
 * JS pinned at 2.5.4 and the Rust at 2.5.8, every response body the phone
 * app read never arrived, so joining by an invite waited on "Connecting to
 * the church computer…" forever, and the e2e phone (which played the old
 * protocol) never showed it.
 */

const APP_DIR = fileURLToPath(new URL('../../..', import.meta.url))
const PLUGINS_DIR = join(APP_DIR, 'node_modules/@tauri-apps')

/** `tauri-plugin-<name>` → its version, from the Rust lockfile. */
function rustPluginVersions(): Map<string, string> {
  const lock = readFileSync(join(APP_DIR, 'tauri/Cargo.lock'), 'utf8')
  const found = lock.matchAll(
    /name = "tauri-plugin-([a-z0-9-]+)"\nversion = "([^"]+)"/g,
  )
  return new Map([...found].map(([, name, version]) => [name, version]))
}

/** `plugin-<name>` → its installed version, for the official JS plugins. */
function jsPluginVersions(): Map<string, string> {
  const plugins = readdirSync(PLUGINS_DIR).filter((dir) =>
    dir.startsWith('plugin-'),
  )
  return new Map(
    plugins.map((dir) => {
      const pkg = join(PLUGINS_DIR, dir, 'package.json')
      const { version } = JSON.parse(readFileSync(pkg, 'utf8'))
      return [dir.replace(/^plugin-/, ''), version as string]
    }),
  )
}

test('each Tauri plugin’s JS is the same version as its Rust crate', () => {
  const rust = rustPluginVersions()
  const js = jsPluginVersions()
  expect(js.get('http'), 'the phone app’s HTTP client').toBeDefined()

  const mismatched = [...js]
    .filter(([name]) => rust.has(name))
    .filter(([name, version]) => rust.get(name) !== version)
    .map(([name, version]) => `${name}: JS ${version}, Rust ${rust.get(name)}`)
  expect(mismatched).toEqual([])
})
