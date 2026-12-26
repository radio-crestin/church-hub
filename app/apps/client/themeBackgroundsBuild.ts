import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { normalizePath } from 'vite'

import { HUB_URL } from '../server/src/service/backend/hubUrl'
import { THEME_BACKGROUND_FILE_REGEX } from '../server/src/service/slide-templates/theme-backgrounds/constants'

/**
 * The built-in themes' photos and videos (tauri/resources/theme-backgrounds,
 * where the desktop app bundles them) in the web app: the browser server's
 * `virtual:theme-backgrounds` module, each file's URL by its name. The
 * public build copies them under `assets/theme-backgrounds/`, named by their
 * content, so the hub caches them for good (nginx.conf's /assets/), and the
 * church computers download the moving backgrounds from there; the
 * service worker leaves them alone (publicAppBuild.ts), so a file downloads
 * only when a theme shows it. The phone app's build links to that copy on
 * the hub instead of bundling them; the desktop build's worker never
 * serves them.
 */
export const THEME_BACKGROUNDS_MODULE = 'virtual:theme-backgrounds'

/**
 * How the browser server reaches the built-in media: from the dev server's
 * file system (`serve`), shipped with the build (`ship`, the public web
 * app), on the public web app at the hub (`link`, the phone app), or not
 * at all (`none`, the desktop app, whose server has them).
 */
export type BuiltInMedia = 'serve' | 'ship' | 'link' | 'none'

/** What the desktop app bundles, and the moving backgrounds it downloads when a church chooses one. */
const DIRS = [
  '../../tauri/resources/theme-backgrounds/',
  '../../assets/moving-backgrounds/',
].map((dir) => normalizePath(fileURLToPath(new URL(dir, import.meta.url))))

/**
 * Where the public build publishes a file under `assets/<folder>/`: its
 * name with its content's hash before its extension.
 */
export function publishedFileName(
  folder: string,
  name: string,
  source: Buffer,
): string {
  const dot = name.lastIndexOf('.')
  const hash = createHash('sha256').update(source).digest('hex').slice(0, 8)
  return `assets/${folder}/${name.slice(0, dot)}-${hash}${name.slice(dot)}`
}

/**
 * The code of a shipped file's URL (`path`, a file in the checkout): from
 * the dev server's file system, or under `assets/<folder>/` named by its
 * content (cached for good by nginx, left alone by the service worker:
 * publicAppBuild.ts), added to this build or, linked, the public web
 * app's copy on the hub: the same name, so any phone app reaches it while
 * the file's content stays the same.
 */
export function shippedFileUrl(
  mode: Exclude<BuiltInMedia, 'none'>,
  path: string,
  folder: string,
  emit: (fileName: string, source: Buffer) => string,
): string {
  if (mode === 'serve') return JSON.stringify(`/@fs${path}`)
  const source = readFileSync(path)
  const name = path.slice(path.lastIndexOf('/') + 1)
  const fileName = publishedFileName(folder, name, source)
  if (mode === 'link') return JSON.stringify(`${HUB_URL}/${fileName}`)
  return `import.meta.ROLLUP_FILE_URL_${emit(fileName, source)}`
}

/**
 * The module's code. `emit` adds a file to the build and returns its
 * reference; `mode` says how files are reached (BuiltInMedia).
 */
export function themeBackgroundsModule(
  mode: BuiltInMedia,
  emit: (fileName: string, source: Buffer) => string,
): string {
  if (mode === 'none') return 'export default {}'
  const urls = DIRS.flatMap((dir) =>
    readdirSync(dir)
      .filter((name) => THEME_BACKGROUND_FILE_REGEX.test(name))
      .map(
        (name) =>
          `${JSON.stringify(name)}: ${shippedFileUrl(mode, `${dir}${name}`, 'theme-backgrounds', emit)}`,
      ),
  )
  return `export default {${urls.join(',')}}`
}
