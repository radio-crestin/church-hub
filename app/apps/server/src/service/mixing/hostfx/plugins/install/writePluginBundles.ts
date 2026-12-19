import { randomUUID } from 'node:crypto'
import {
  chmodSync,
  mkdirSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { dirname, join } from 'node:path'

import type { BundleFile } from './bundleFile'
import { bundleNames } from './bundleNames'

/**
 * Writes the plug-ins into `folder`, each whole or not at all: unpacked in a
 * staging folder beside them, then moved into place, replacing an older copy
 * of the same name (an update). macOS bundles' links are kept, except on
 * Windows, where they mean nothing. Returns the plug-ins' paths.
 */
export function writePluginBundles(
  files: BundleFile[],
  folder: string,
): string[] {
  const staging = join(folder, `.installing-${randomUUID()}`)
  try {
    for (const file of files) {
      const target = join(staging, file.path)
      mkdirSync(dirname(target), { recursive: true })
      if (file.link) {
        if (process.platform !== 'win32')
          symlinkSync(file.data.toString('utf-8'), target)
        continue
      }
      writeFileSync(target, file.data)
      if (file.mode && process.platform !== 'win32')
        chmodSync(target, file.mode)
    }
    return bundleNames(files).map((name) => {
      const installed = join(folder, name)
      rmSync(installed, { recursive: true, force: true })
      renameSync(join(staging, name), installed)
      return installed
    })
  } finally {
    rmSync(staging, { recursive: true, force: true })
  }
}
