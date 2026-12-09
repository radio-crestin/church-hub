import { stat } from 'node:fs/promises'

import { resolveBackgroundMediaPath } from './resolveBackgroundMediaPath'

/**
 * Where this computer keeps a gallery file, or null when it has no copy
 * (the browser never has one: worker/shims). Throws
 * BackgroundMediaError 400 for a malformed id.
 */
export async function findLocalBackgroundMedia(
  id: string,
): Promise<string | null> {
  const path = resolveBackgroundMediaPath(id)
  const info = await stat(path).catch(() => null)
  return info?.isFile() ? path : null
}
