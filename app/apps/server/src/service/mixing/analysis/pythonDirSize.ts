import { readdir, stat } from 'node:fs/promises'
import { join } from 'node:path'

/** What a folder takes on disk, read without blocking the server. */
export async function pythonDirSize(dir: string): Promise<number> {
  const entries = await readdir(dir, { withFileTypes: true }).catch(
    (error: NodeJS.ErrnoException) => {
      // Not installed yet: nothing on disk. Anything else is a real failure.
      if (error.code === 'ENOENT') return []
      throw error
    },
  )
  let total = 0
  for (const entry of entries) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) total += await pythonDirSize(full)
    else if (entry.isFile()) total += (await stat(full)).size
  }
  return total
}
