/** biome-ignore-all lint/suspicious/noConsole: build script output */
import { existsSync } from 'node:fs'

const PLUGINS = '/usr/lib/x86_64-linux-gnu/gstreamer-1.0'

/** The Ubuntu package of each media plug-in the app's pages can't do without. */
const NEEDED = {
  'libgstisomp4.so': 'gstreamer1.0-plugins-good',
  'libgstvideoparsersbad.so': 'gstreamer1.0-plugins-bad',
  'libgstlibav.so': 'gstreamer1.0-libav',
  'libgstpulseaudio.so': 'gstreamer1.0-plugins-good',
  'libgstopengl.so': 'gstreamer1.0-gl',
}

/**
 * Says which media plug-ins this computer lacks: the AppImage bundler packs
 * the ones it finds here (bundleMediaFramework), and says nothing of the rest,
 * whose videos then stay black in the app.
 */
export function checkMediaPlugins() {
  const absent = Object.entries(NEEDED).filter(
    ([plugin]) => !existsSync(`${PLUGINS}/${plugin}`),
  )
  const missing = [...new Set(absent.map(([, pkg]) => pkg))]
  if (missing.length === 0) return
  console.warn(
    `\x1b[33mAn AppImage built here won't play every video: apt install ${missing.join(' ')} before bundling one.\x1b[0m`,
  )
}
