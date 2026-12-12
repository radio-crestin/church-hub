import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { normalizePath } from 'vite'

import { THEME_BACKGROUND_FILE_REGEX } from '../server/src/service/slide-templates/theme-backgrounds/constants'

/**
 * The built-in themes' photos and videos (tauri/resources/theme-backgrounds,
 * where the desktop app bundles them) in the web app: the browser server's
 * `virtual:theme-backgrounds` module, each file's URL by its name. The
 * public build copies them under `assets/theme-backgrounds/`, named by their
 * content, so the hub caches them for good (nginx.conf's /assets/); the
 * service worker leaves them alone (publicAppBuild.ts), so a file downloads
 * only when a theme shows it. The desktop build's worker never serves them.
 */
export const THEME_BACKGROUNDS_MODULE = 'virtual:theme-backgrounds'

const DIR = normalizePath(
  fileURLToPath(
    new URL('../../tauri/resources/theme-backgrounds/', import.meta.url),
  ),
)

/** The file's name with its content's hash before its extension. */
function hashedName(name: string, source: Buffer): string {
  const dot = name.lastIndexOf('.')
  const hash = createHash('sha256').update(source).digest('hex').slice(0, 8)
  return `${name.slice(0, dot)}-${hash}${name.slice(dot)}`
}

/**
 * The code of a shipped file's URL (`path`, a file in the checkout): from
 * the dev server's file system, or added to the build under
 * `assets/<folder>/` named by its content (cached for good by nginx, left
 * alone by the service worker: publicAppBuild.ts).
 */
export function shippedFileUrl(
  mode: 'serve' | 'ship',
  path: string,
  folder: string,
  emit: (fileName: string, source: Buffer) => string,
): string {
  if (mode === 'serve') return JSON.stringify(`/@fs${path}`)
  const source = readFileSync(path)
  const name = path.slice(path.lastIndexOf('/') + 1)
  const fileName = `assets/${folder}/${hashedName(name, source)}`
  return `import.meta.ROLLUP_FILE_URL_${emit(fileName, source)}`
}

/**
 * The module's code. `emit` adds a file to the build and returns its
 * reference; `mode` says how files are reached: from the dev server's file
 * system, shipped with the public build, or not at all.
 */
export function themeBackgroundsModule(
  mode: 'serve' | 'ship' | 'none',
  emit: (fileName: string, source: Buffer) => string,
): string {
  if (mode === 'none') return 'export default {}'
  const names = readdirSync(DIR).filter((name) =>
    THEME_BACKGROUND_FILE_REGEX.test(name),
  )
  const urls = names.map(
    (name) =>
      `${JSON.stringify(name)}: ${shippedFileUrl(mode, `${DIR}${name}`, 'theme-backgrounds', emit)}`,
  )
  return `export default {${urls.join(',')}}`
}
