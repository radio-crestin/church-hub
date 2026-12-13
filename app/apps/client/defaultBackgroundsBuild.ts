import { statSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { normalizePath } from 'vite'

import { type BuiltInMedia, shippedFileUrl } from './themeBackgroundsBuild'
import { DEFAULT_BACKGROUND_MEDIA } from '../server/src/service/background-media/constants'

/**
 * The built-in gallery files (DEFAULT_BACKGROUND_MEDIA, which the desktop
 * app bundles from tauri/resources/default-backgrounds) in the web app:
 * the browser server's `virtual:default-backgrounds` module, each file's
 * URL and size by its gallery id. Shipped (or, in the phone app, linked
 * on the hub) like the themes' backgrounds (themeBackgroundsBuild.ts),
 * under `assets/default-backgrounds/`; never uploaded to a church's
 * storage, so never counted in it.
 */
export const DEFAULT_BACKGROUNDS_MODULE = 'virtual:default-backgrounds'

const DIR = normalizePath(
  fileURLToPath(
    new URL('../../tauri/resources/default-backgrounds/', import.meta.url),
  ),
)

/** The module's code; see themeBackgroundsModule for `mode` and `emit`. */
export function defaultBackgroundsModule(
  mode: BuiltInMedia,
  emit: (fileName: string, source: Buffer) => string,
): string {
  if (mode === 'none') return 'export default {}'
  const addedAt = Date.now()
  const files = DEFAULT_BACKGROUND_MEDIA.map(({ fileName, id }) => {
    const path = `${DIR}${fileName}`
    const url = shippedFileUrl(mode, path, 'default-backgrounds', emit)
    const { size } = statSync(path)
    return `${JSON.stringify(id)}: { url: ${url}, size: ${size}, addedAt: ${addedAt} }`
  })
  return `export default {${files.join(',')}}`
}
