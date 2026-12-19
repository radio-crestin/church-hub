import { posix } from 'node:path'

const BUNDLE = /\.(vst3|clap)$/i

/**
 * A zip entry's path under the plug-in folder, from its first `.vst3` or
 * `.clap` folder on ("Vendor 1.2/Reverb.vst3/Contents/x" → "Reverb.vst3/Contents/x");
 * null for what sits outside any plug-in (a readme, macOS's `__MACOSX`) and
 * for any path that would climb out (`..`, an absolute path).
 */
export function bundlePath(entry: string): string | null {
  const parts = entry.replaceAll('\\', '/').split('/').filter(Boolean)
  if (parts.some((p) => p === '..' || p === '.') || entry.startsWith('/'))
    return null
  if (parts[0] === '__MACOSX') return null
  const root = parts.findIndex((p) => BUNDLE.test(p))
  return root < 0 ? null : posix.join(...parts.slice(root))
}
